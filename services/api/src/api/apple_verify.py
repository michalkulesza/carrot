"""Verification of Sign in with Apple identity tokens."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
from dataclasses import dataclass
from typing import Any

import jwt
from fastapi import HTTPException

from api.config import settings
from api.services.apple import APPLE_ISSUER

_jwks_client = jwt.PyJWKClient(f"{APPLE_ISSUER}/auth/keys", cache_keys=True)


@dataclass(frozen=True)
class AppleIdentity:
    sub: str
    email: str | None  # lowercased, and only when Apple says it is verified
    client_id: str  # the app (bundle id) the token was issued for


def _as_bool(value: Any) -> bool:
    if isinstance(value, str):
        return value.strip().lower() == "true"
    return bool(value)


async def verify_apple_identity(identity_token: str, nonce: str) -> AppleIdentity:
    try:
        signing_key = await asyncio.to_thread(_jwks_client.get_signing_key_from_jwt, identity_token)
        claims = jwt.decode(
            identity_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=[b for b in (settings.apple_bundle_id, settings.apple_dev_bundle_id) if b],
            issuer=APPLE_ISSUER,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=400, detail="APPLE_TOKEN_INVALID")

    expected_nonce = hashlib.sha256(nonce.encode()).hexdigest()
    token_nonce = str(claims.get("nonce") or "")
    if not hmac.compare_digest(expected_nonce, token_nonce):
        raise HTTPException(status_code=400, detail="APPLE_TOKEN_INVALID")

    raw_email = claims.get("email")
    email = raw_email.lower() if raw_email and _as_bool(claims.get("email_verified")) else None
    return AppleIdentity(sub=claims["sub"], email=email, client_id=claims["aud"])
