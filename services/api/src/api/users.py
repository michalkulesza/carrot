import uuid
from datetime import datetime

import sentry_sdk
from fastapi import Depends, HTTPException, Response, status
from fastapi.responses import JSONResponse
from fastapi_users import BaseUserManager, FastAPIUsers, InvalidPasswordException, UUIDIDMixin
from fastapi_users.authentication import AuthenticationBackend, BearerTransport, CookieTransport, JWTStrategy
from fastapi_users.db import SQLAlchemyBaseUserTableUUID, SQLAlchemyUserDatabase
from fastapi_users import schemas
from sqlalchemy import Boolean, String, Text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy import DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from api.auth_cookie import COOKIE_MAX_AGE, COOKIE_NAME, clear_auth_cookie, set_auth_cookie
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
    apple_sub: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    apple_refresh_token: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Google/Apple/email-code accounts get a random password nobody knows, so hashed_password alone
    # can't say whether the user can sign in with one. True once they chose a password (signup,
    # change-password) or logged in with it.
    has_password: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    password_changed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


def presence_nickname(user: User) -> str:
    return user.nickname or user.email.split("@")[0]


class UserRead(schemas.BaseUser[uuid.UUID]):
    nickname: str | None = None
    active_household_id: uuid.UUID | None = None
    google_account: bool = False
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
        return await super().update(user_update, user, safe=safe, request=request)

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


# Mobile bearer tokens (SecureStore, shared with the share extension) have no refresh flow yet, so
# they keep a long lifetime. Web sessions use the short, sliding cookie from api.auth_cookie.
BEARER_TOKEN_LIFETIME = 60 * 60 * 24 * 30


class AuthCookieTransport(CookieTransport):
    """Routes fastapi-users' cookie login/logout through the shared auth_cookie helpers."""

    def __init__(self) -> None:
        super().__init__(cookie_name=COOKIE_NAME, cookie_max_age=COOKIE_MAX_AGE)

    def _set_login_cookie(self, response: Response, token: str) -> Response:
        return set_auth_cookie(response, token)

    def _set_logout_cookie(self, response: Response) -> Response:
        return clear_auth_cookie(response)


cookie_transport = AuthCookieTransport()


def get_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(secret=settings.secret, lifetime_seconds=BEARER_TOKEN_LIFETIME)


def get_cookie_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(secret=settings.secret, lifetime_seconds=COOKIE_MAX_AGE)


async def issue_auth_response(user: "User", payload: dict | None = None) -> JSONResponse:
    """Sign-in response for the custom auth routes: a bearer token in the body for mobile and the
    short-lived session cookie for web."""
    access_token = await get_jwt_strategy().write_token(user)
    response = JSONResponse({**(payload or {}), "access_token": access_token, "token_type": "bearer"})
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
    sentry_sdk.set_user({"id": str(user.id), "email": user.email})
    if user.email == SHOWCASE_EMAIL:
        await session.execute(update(User).where(User.id == user.id).values(last_activity_at=datetime.utcnow()))
        await session.commit()
    return user
