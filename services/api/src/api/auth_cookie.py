"""The web session cookie: one code path for setting/clearing it, plus sliding renewal.

Web sessions use a short-lived JWT in an HttpOnly cookie that is re-issued while the user keeps
using the app. Mobile clients use a separate, longer-lived bearer token (see api.users).
"""

import time
from collections.abc import Mapping

import jwt
from fastapi import Request, Response
from fastapi.security import APIKeyCookie
from fastapi_users.jwt import decode_jwt, generate_jwt
from starlette.datastructures import MutableHeaders
from starlette.requests import HTTPConnection
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from api import signing_keys
from api.config import settings

# `__Host-` makes browsers pin the cookie to this exact host (Secure, Path=/, no Domain), so a sibling
# subdomain can't plant or overwrite it. It requires Secure, so plain-HTTP local dev (LAN IPs, where
# cookie_secure is off) keeps the legacy name. Deploys moving from the legacy name stay signed in:
# both names are read, the new one is issued, and the legacy one is expired on the next response.
HOST_COOKIE_NAME = "__Host-pk_auth"
LEGACY_COOKIE_NAME = "pk_auth"


def active_cookie_name() -> str:
    return HOST_COOKIE_NAME if settings.auth_cookie_secure else LEGACY_COOKIE_NAME


COOKIE_NAME = active_cookie_name()
COOKIE_MAX_AGE = 60 * 60 * 24 * 7
# A cookie token older than this is re-issued on the next successful request (sliding session).
COOKIE_RENEW_AFTER_SECONDS = 60 * 60 * 24
# However often a cookie is renewed, the session ends this long after the original sign-in.
ABSOLUTE_SESSION_SECONDS = 60 * 60 * 24 * 30
JWT_AUDIENCE = ["fastapi-users:auth"]


def encode_session_token(claims: dict, lifetime_seconds: int) -> str:
    return generate_jwt(claims, signing_keys.derive_key(signing_keys.SESSION), lifetime_seconds)


def decode_session_token(token: str) -> dict:
    try:
        return decode_jwt(token, signing_keys.derive_key(signing_keys.SESSION), JWT_AUDIENCE)
    except jwt.InvalidSignatureError:
        # Tokens issued before per-purpose keys are signed with the raw secret. They all expire within
        # BEARER_TOKEN_LIFETIME (30 days) of that deploy and renewals use the new key, so this fallback
        # can be deleted after that.
        return decode_jwt(token, settings.secret, JWT_AUDIENCE)


def read_auth_cookie(cookies: Mapping[str, str]) -> str | None:
    """The session token from the new cookie, falling back to the legacy-named one."""
    return cookies.get(active_cookie_name()) or cookies.get(LEGACY_COOKIE_NAME)


class DualNameAuthCookie(APIKeyCookie):
    """OpenAPI/dependency scheme that reads the session cookie under its current or legacy name."""

    def __init__(self) -> None:
        super().__init__(name=active_cookie_name(), auto_error=False)

    async def __call__(self, request: Request) -> str | None:
        return read_auth_cookie(request.cookies)


def _cookie_args() -> dict:
    return {"path": "/", "secure": settings.auth_cookie_secure, "httponly": True, "samesite": "lax"}


def _expire_legacy_cookie(response: Response) -> None:
    if active_cookie_name() != LEGACY_COOKIE_NAME:
        response.set_cookie(LEGACY_COOKIE_NAME, "", max_age=0, **_cookie_args())


def set_auth_cookie(response: Response, token: str) -> Response:
    response.set_cookie(active_cookie_name(), token, max_age=COOKIE_MAX_AGE, **_cookie_args())
    _expire_legacy_cookie(response)
    return response


def clear_auth_cookie(response: Response) -> Response:
    response.set_cookie(active_cookie_name(), "", max_age=0, **_cookie_args())
    _expire_legacy_cookie(response)
    return response


def renewed_cookie_token(token: str, now: float | None = None) -> str | None:
    """A fresh cookie token for a valid one issued over COOKIE_RENEW_AFTER_SECONDS ago, else None."""
    try:
        data = decode_session_token(token)
    except jwt.PyJWTError:
        return None
    subject, expires_at = data.get("sub"), data.get("exp")
    if not subject or not isinstance(expires_at, int | float):
        return None
    issued_at = expires_at - COOKIE_MAX_AGE
    current = now if now is not None else time.time()
    if current - issued_at < COOKIE_RENEW_AFTER_SECONDS:
        return None
    # Tokens from before auth_time existed count as signed in when they were issued.
    auth_time = data.get("auth_time", issued_at)
    if not isinstance(auth_time, int | float):
        return None
    remaining = auth_time + ABSOLUTE_SESSION_SECONDS - current
    if remaining <= 0:
        return None
    claims = {
        "sub": subject,
        "aud": JWT_AUDIENCE,
        "tv": data.get("tv", 0),
        "auth_time": int(auth_time),
        "kind": "cookie",
    }
    return encode_session_token(claims, int(min(COOKIE_MAX_AGE, remaining)))


class AuthCookieRenewalMiddleware:
    """Re-issues the session cookie on successful responses once it is a day old, so active web
    users stay signed in while an idle or stolen cookie still expires after COOKIE_MAX_AGE."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        token = read_auth_cookie(HTTPConnection(scope).cookies) if scope["type"] == "http" else None
        renewed = renewed_cookie_token(token) if token else None
        if renewed is None:
            await self.app(scope, receive, send)
            return

        async def send_with_renewed_cookie(message: Message) -> None:
            if message["type"] == "http.response.start" and message["status"] < 400:
                headers = MutableHeaders(scope=message)
                names = (f"{active_cookie_name()}=", f"{LEGACY_COOKIE_NAME}=")
                already_set = any(value.startswith(names) for value in headers.getlist("set-cookie"))
                if not already_set:  # login/logout responses manage the cookie themselves
                    for value in set_auth_cookie(Response(), renewed).headers.getlist("set-cookie"):
                        headers.append("set-cookie", value)
            await send(message)

        await self.app(scope, receive, send_with_renewed_cookie)
