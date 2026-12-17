"""The web session cookie: one code path for setting/clearing it, plus sliding renewal.

Web sessions use a short-lived JWT in an HttpOnly cookie that is re-issued while the user keeps
using the app. Mobile clients use a separate, longer-lived bearer token (see api.users).
"""

import time

import jwt
from fastapi import Response
from fastapi_users.jwt import decode_jwt, generate_jwt
from starlette.datastructures import MutableHeaders
from starlette.requests import HTTPConnection
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from api.config import settings

COOKIE_NAME = "pk_auth"
COOKIE_MAX_AGE = 60 * 60 * 24 * 7
# A cookie token older than this is re-issued on the next successful request (sliding session).
COOKIE_RENEW_AFTER_SECONDS = 60 * 60 * 24
# However often a cookie is renewed, the session ends this long after the original sign-in.
ABSOLUTE_SESSION_SECONDS = 60 * 60 * 24 * 30
JWT_AUDIENCE = ["fastapi-users:auth"]


def set_auth_cookie(response: Response, token: str) -> Response:
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=COOKIE_MAX_AGE,
        path="/",
        secure=settings.auth_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response


def clear_auth_cookie(response: Response) -> Response:
    response.set_cookie(
        COOKIE_NAME,
        "",
        max_age=0,
        path="/",
        secure=settings.auth_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response


def renewed_cookie_token(token: str, now: float | None = None) -> str | None:
    """A fresh cookie token for a valid one issued over COOKIE_RENEW_AFTER_SECONDS ago, else None."""
    try:
        data = decode_jwt(token, settings.secret, JWT_AUDIENCE)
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
    claims = {"sub": subject, "aud": JWT_AUDIENCE, "tv": data.get("tv", 0), "auth_time": int(auth_time)}
    return generate_jwt(claims, settings.secret, int(min(COOKIE_MAX_AGE, remaining)))


class AuthCookieRenewalMiddleware:
    """Re-issues the session cookie on successful responses once it is a day old, so active web
    users stay signed in while an idle or stolen cookie still expires after COOKIE_MAX_AGE."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        token = HTTPConnection(scope).cookies.get(COOKIE_NAME) if scope["type"] == "http" else None
        renewed = renewed_cookie_token(token) if token else None
        if renewed is None:
            await self.app(scope, receive, send)
            return

        async def send_with_renewed_cookie(message: Message) -> None:
            if message["type"] == "http.response.start" and message["status"] < 400:
                headers = MutableHeaders(scope=message)
                already_set = any(value.startswith(f"{COOKIE_NAME}=") for value in headers.getlist("set-cookie"))
                if not already_set:  # login/logout responses manage the cookie themselves
                    headers.append("set-cookie", set_auth_cookie(Response(), renewed).headers["set-cookie"])
            await send(message)

        await self.app(scope, receive, send_with_renewed_cookie)
