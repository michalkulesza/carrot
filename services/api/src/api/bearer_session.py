"""Renewal of mobile bearer tokens, so active users aren't signed out every 30 days."""

import time

import jwt
from fastapi_users.jwt import decode_jwt, generate_jwt

from api.auth_cookie import JWT_AUDIENCE
from api.config import settings
from api.users import BEARER_ABSOLUTE_SESSION_SECONDS, BEARER_TOKEN_LIFETIME, signed_in_at, is_bearer_token

# Replacing a token that would gain less than this isn't worth a new one.
MIN_RENEWAL_GAIN_SECONDS = 60 * 60 * 24


def renewed_bearer_token(token: str, now: float | None = None) -> str | None:
    """A longer-lived copy of a valid bearer token, or None if it would gain under a day.

    Only decodes the token: the caller must already have checked the user and token_version. The
    version is copied from the presented token, so a bump racing a renewal kills the new token too.
    """
    try:
        data = decode_jwt(token, settings.secret, JWT_AUDIENCE)
    except jwt.PyJWTError:
        return None
    subject, expires_at = data.get("sub"), data.get("exp")
    if not subject or not isinstance(expires_at, int | float) or not is_bearer_token(data):
        return None
    auth_time = signed_in_at(data, expires_at - BEARER_TOKEN_LIFETIME)
    if auth_time is None:
        return None
    current = now if now is not None else time.time()
    new_expires_at = min(current + BEARER_TOKEN_LIFETIME, auth_time + BEARER_ABSOLUTE_SESSION_SECONDS)
    if new_expires_at - expires_at < MIN_RENEWAL_GAIN_SECONDS:
        return None
    claims = {
        "sub": subject,
        "aud": JWT_AUDIENCE,
        "tv": data.get("tv", 0),
        "auth_time": int(auth_time),
        "kind": "bearer",
    }
    return generate_jwt(claims, settings.secret, int(new_expires_at - current))


def bearer_signed_in_at(token: str | None, user) -> float | None:
    """When the bearer session behind `token` began, if it is a valid bearer token of this very user.

    Used to tell a person who has just signed in from a stolen session; the cookie never counts.
    """
    if not token:
        return None
    try:
        data = decode_jwt(token, settings.secret, JWT_AUDIENCE)
    except jwt.PyJWTError:
        return None
    if data.get("kind") != "bearer" or data.get("sub") != str(user.id) or data.get("tv", 0) != user.token_version:
        return None
    return signed_in_at(data, None) if "auth_time" in data else None
