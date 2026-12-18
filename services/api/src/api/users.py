import math
import time
import uuid
from datetime import datetime

import sentry_sdk
import jwt
from fastapi import Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi_users import BaseUserManager, FastAPIUsers, InvalidPasswordException, UUIDIDMixin, exceptions
from fastapi_users.jwt import decode_jwt, generate_jwt
from fastapi_users.authentication import AuthenticationBackend, BearerTransport, CookieTransport, JWTStrategy
from fastapi_users.db import SQLAlchemyBaseUserTableUUID, SQLAlchemyUserDatabase
from fastapi_users import schemas
from sqlalchemy import Boolean, Integer, String, Text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from api.auth_cookie import (
    ABSOLUTE_SESSION_SECONDS,
    COOKIE_MAX_AGE,
    DualNameAuthCookie,
    active_cookie_name,
    clear_auth_cookie,
    set_auth_cookie,
)
from api.config import settings
from api.database import Base, get_async_session
from api.login_limits import record_login_failure
from api.services.apple import revoke_apple_refresh_token


class User(SQLAlchemyBaseUserTableUUID, Base):
    __tablename__ = "users"
    nickname: Mapped[str | None] = mapped_column(String(50), nullable=True)
    active_household_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("households.id", ondelete="SET NULL"),
        nullable=True,
    )
    last_activity_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    google_account: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Set when the user explicitly disconnects Google: Google sign-in then refuses the account
    # (otherwise a verified Google email would sign into any account with that address).
    google_disconnected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    apple_sub: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    apple_refresh_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Google/Apple/email-code accounts get a random password nobody knows, so hashed_password alone
    # can't say whether the user can sign in with one. True once they chose a password (signup,
    # change-password) or logged in with it.
    has_password: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    # Embedded in every session token; bumping it signs the user out everywhere (password/email change,
    # Google disconnect, "log out everywhere").
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")

    @property
    def apple_account(self) -> bool:
        return self.apple_sub is not None


def presence_nickname(user: User) -> str:
    return user.nickname or user.email.split("@")[0]


class UserRead(schemas.BaseUser[uuid.UUID]):
    nickname: str | None = None
    active_household_id: uuid.UUID | None = None
    google_account: bool = False
    apple_account: bool = False
    has_password: bool = False
    password_changed_at: datetime | None = None


class UserCreate(schemas.BaseUserCreate):
    nickname: str | None = None
    google_account: bool = False
    has_password: bool = False


class UserUpdate(schemas.BaseUserUpdate):
    nickname: str | None = None


async def get_user_db(session: AsyncSession = Depends(get_async_session)):
    yield SQLAlchemyUserDatabase(session, User)


SHOWCASE_EMAIL = "showcase@demo.com"


def _kick_streams(user_id: uuid.UUID) -> None:
    from api.stream_guard import kick_user  # lazy: stream_guard imports this module

    kick_user(user_id)


class UserManager(UUIDIDMixin, BaseUserManager[User, uuid.UUID]):
    reset_password_token_secret = settings.secret
    verification_token_secret = settings.secret

    async def validate_password(self, password: str, user) -> None:
        if len(password) < 8:
            raise InvalidPasswordException(reason="PASSWORD_TOO_SHORT")

    async def authenticate(self, credentials):
        user = await super().authenticate(credentials)
        if user is None:
            record_login_failure(credentials.username)
        elif not user.has_password:
            # A correct password proves it is a real one (the random placeholders can't be guessed).
            await self.user_db.update(user, {"has_password": True})
        return user

    async def on_after_login(self, user, request=None, response=None) -> None:
        from api.services.ai_consent import reset_showcase_consent_on_login  # lazy: ai_consent imports this module

        await reset_showcase_consent_on_login(user)

    async def update(self, user_update, user, safe: bool = False, request=None):
        if user.email == SHOWCASE_EMAIL and (user_update.email or user_update.password):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The showcase account's email and password can't be changed.",
            )
        credentials_change = bool(user_update.email or user_update.password)
        updated = await super().update(user_update, user, safe=safe, request=request)
        if credentials_change:
            updated = await self.user_db.update(updated, {"token_version": updated.token_version + 1})
            _kick_streams(updated.id)
        return updated

    async def on_after_reset_password(self, user, request=None) -> None:
        await self.user_db.update(user, {"token_version": user.token_version + 1})
        _kick_streams(user.id)

    async def delete(self, user, request=None):
        if user.email == SHOWCASE_EMAIL:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The showcase account can't be deleted.",
            )
        await revoke_apple_refresh_token(user.apple_refresh_token)
        return await super().delete(user, request=request)


async def get_user_manager(user_db: SQLAlchemyUserDatabase = Depends(get_user_db)):
    yield UserManager(user_db)


# Mobile bearer tokens (SecureStore, shared with the share extension) last longer than web cookies and
# are swapped for fresh ones by POST /auth/renew-session. Web sessions use the short, sliding cookie
# from api.auth_cookie.
BEARER_TOKEN_LIFETIME = 60 * 60 * 24 * 30
# Active mobile users sign in about once a year, while a stolen token can't be kept alive forever.
BEARER_ABSOLUTE_SESSION_SECONDS = 60 * 60 * 24 * 365


def signed_in_at(data: dict, default: float) -> float | None:
    """The token's auth_time (or `default` if it has none); None when it is not a plain finite number."""
    auth_time = data.get("auth_time", default)
    if isinstance(auth_time, bool) or not isinstance(auth_time, int | float) or not math.isfinite(auth_time):
        return None
    return auth_time


def is_bearer_token(data: dict) -> bool:
    """Whether the claims belong to a mobile bearer token rather than a web cookie token.

    Tokens issued before `kind` existed count as bearer only if they were issued for the full bearer
    lifetime (or predate auth_time), so a short-lived web cookie can't pass as a year-long mobile session.
    """
    kind = data.get("kind")
    if kind is not None:
        return kind == "bearer"
    if "auth_time" not in data:
        return True
    auth_time, expires_at = signed_in_at(data, 0), data.get("exp")
    return auth_time is not None and expires_at - auth_time >= BEARER_TOKEN_LIFETIME


class VersionedJWTStrategy(JWTStrategy):
    """JWTs that carry the user's token_version, the original sign-in time (auth_time) and the kind
    of client they were issued for ("bearer" or "cookie").

    A token is rejected once the user's token_version has moved on, or once it is too far past
    auth_time however often it was renewed: BEARER_ABSOLUTE_SESSION_SECONDS for bearer tokens read by
    the bearer strategy, ABSOLUTE_SESSION_SECONDS for everything else. Tokens from before these claims
    existed count as version 0 and as signed in when they were issued.
    """

    def __init__(self, *args, kind: str, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self.kind = kind

    async def write_token(self, user) -> str:
        data = {
            "sub": str(user.id),
            "aud": self.token_audience,
            "tv": user.token_version,
            "auth_time": int(time.time()),
            "kind": self.kind,
        }
        return generate_jwt(data, self.encode_key, self.lifetime_seconds, algorithm=self.algorithm)

    def _absolute_session_seconds(self, data: dict) -> int:
        if self.kind == "bearer" and is_bearer_token(data):
            return BEARER_ABSOLUTE_SESSION_SECONDS
        return ABSOLUTE_SESSION_SECONDS

    async def read_token(self, token, user_manager):
        if token is None:
            return None
        try:
            data = decode_jwt(token, self.decode_key, self.token_audience, algorithms=[self.algorithm])
        except jwt.PyJWTError:
            return None
        user_id, expires_at = data.get("sub"), data.get("exp")
        if user_id is None or not isinstance(expires_at, int | float) or self.lifetime_seconds is None:
            return None
        auth_time = signed_in_at(data, expires_at - self.lifetime_seconds)
        if auth_time is None or time.time() - auth_time > self._absolute_session_seconds(data):
            return None
        try:
            user = await user_manager.get(user_manager.parse_id(user_id))
        except (exceptions.UserNotExists, exceptions.InvalidID):
            return None
        if data.get("tv", 0) != user.token_version:
            return None
        return user


class AuthCookieTransport(CookieTransport):
    """Routes fastapi-users' cookie login/logout through the shared auth_cookie helpers."""

    def __init__(self) -> None:
        super().__init__(cookie_name=active_cookie_name(), cookie_max_age=COOKIE_MAX_AGE)
        self.scheme = DualNameAuthCookie()

    def _set_login_cookie(self, response: Response, token: str) -> Response:
        return set_auth_cookie(response, token)

    def _set_logout_cookie(self, response: Response) -> Response:
        return clear_auth_cookie(response)


cookie_transport = AuthCookieTransport()


def get_jwt_strategy() -> JWTStrategy:
    return VersionedJWTStrategy(secret=settings.secret, lifetime_seconds=BEARER_TOKEN_LIFETIME, kind="bearer")


def get_cookie_jwt_strategy() -> JWTStrategy:
    return VersionedJWTStrategy(secret=settings.secret, lifetime_seconds=COOKIE_MAX_AGE, kind="cookie")


def wants_bearer_token(request: Request) -> bool:
    """Native clients (no cookie jar) read the token from the body; browsers send an Origin header on
    every POST and only ever need the HttpOnly cookie, so the body stays token-free for them."""
    return not (request.headers.get("origin") or request.headers.get("sec-fetch-site"))


async def issue_auth_response(user: "User", request: Request, payload: dict | None = None) -> JSONResponse:
    """Sign-in response for the custom auth routes: a bearer token in the body for mobile only and the
    short-lived session cookie for web."""
    body = dict(payload or {})
    if wants_bearer_token(request):
        body["access_token"] = await get_jwt_strategy().write_token(user)
        body["token_type"] = "bearer"
    response = JSONResponse(body)
    return set_auth_cookie(response, await get_cookie_jwt_strategy().write_token(user))


auth_backend = AuthenticationBackend(
    name="cookie",
    transport=cookie_transport,
    get_strategy=get_cookie_jwt_strategy,
)

bearer_transport = BearerTransport(tokenUrl="/api/auth/jwt/login")

jwt_backend = AuthenticationBackend(
    name="jwt",
    transport=bearer_transport,
    get_strategy=get_jwt_strategy,
)

fastapi_users_instance = FastAPIUsers[User, uuid.UUID](get_user_manager, [auth_backend, jwt_backend])
_current_active_user = fastapi_users_instance.current_user(active=True)


async def current_active_user(
    user: User = Depends(_current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Wraps fastapi-users' dependency to bump the showcase account's
    last_activity_at on every authenticated request, so the idle-reset loop
    only resets it after a real gap in usage, not a fixed clock tick."""
    sentry_sdk.set_user({"id": str(user.id)})
    if user.email == SHOWCASE_EMAIL:
        await session.execute(update(User).where(User.id == user.id).values(last_activity_at=datetime.utcnow()))
        await session.commit()
    return user
