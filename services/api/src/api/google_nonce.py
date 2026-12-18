"""Nonce for Google Sign-In on the web.

The web client asks for a nonce, passes it to Google (it ends up in the ID token's `nonce` claim)
and the browser keeps an HMAC-signed, HttpOnly cookie carrying the same nonce. Sign-in and "connect
Google" require claim and cookie to match, so a token minted for another session (or replayed after
use) is rejected. This covers only tokens requested by the web client: native SDKs may add a nonce
of their own (iOS always does) that has no cookie to match (see api.google_verify).
"""

import hashlib
import hmac
import secrets
import time

from fastapi import Response

from api import signing_keys
from api.config import settings

COOKIE_NAME = "pk_google_nonce"
# Covers both endpoints that check it: /api/auth/google and /api/users/me/google/connect.
COOKIE_PATH = "/api"
NONCE_TTL_SECONDS = 10 * 60

# Best-effort single use inside this process; the cleared cookie covers honest clients.
_used: dict[str, float] = {}


def _sign(payload: str) -> str:
    key = signing_keys.derive_key(signing_keys.GOOGLE_NONCE)
    return hmac.new(key.encode(), payload.encode(), hashlib.sha256).hexdigest()


def new_nonce() -> str:
    return secrets.token_urlsafe(32)


def cookie_value(nonce: str, now: float | None = None) -> str:
    expires_at = int((now if now is not None else time.time()) + NONCE_TTL_SECONDS)
    payload = f"{nonce}.{expires_at}"
    return f"{payload}.{_sign(payload)}"


def nonce_from_cookie(value: str | None, now: float | None = None) -> str | None:
    """The nonce in a valid, unexpired cookie value, else None."""
    if not value:
        return None
    parts = value.split(".")
    if len(parts) != 3:
        return None
    nonce, expires_at, signature = parts
    if not hmac.compare_digest(signature, _sign(f"{nonce}.{expires_at}")):
        return None
    try:
        if float(expires_at) < (now if now is not None else time.time()):
            return None
    except ValueError:
        return None
    return nonce


def consume_nonce(nonce: str) -> bool:
    """Marks the nonce used; False if it was already used."""
    current = time.time()
    for key, expires_at in list(_used.items()):
        if expires_at < current:
            del _used[key]
    if nonce in _used:
        return False
    _used[nonce] = current + NONCE_TTL_SECONDS
    return True


def set_nonce_cookie(response: Response, nonce: str) -> Response:
    response.set_cookie(
        COOKIE_NAME,
        cookie_value(nonce),
        max_age=NONCE_TTL_SECONDS,
        path=COOKIE_PATH,
        secure=settings.auth_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response


def clear_nonce_cookie(response: Response) -> Response:
    response.delete_cookie(
        COOKIE_NAME,
        path=COOKIE_PATH,
        secure=settings.auth_cookie_secure,
        httponly=True,
        samesite="lax",
    )
    return response
