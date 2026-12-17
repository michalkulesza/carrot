"""Verification of Google ID tokens, shared by Google sign-in and "connect Google" in Settings."""

from __future__ import annotations

import secrets

from fastapi import HTTPException
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from api.config import settings
from api.google_nonce import consume_nonce, nonce_from_cookie

_VALID_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def verify_google_identity(id_token: str, nonce_cookie: str | None) -> tuple[dict, str | None]:
    """Validates the token and returns (claims, nonce claim or None). Raises GOOGLE_TOKEN_INVALID."""
    try:
        idinfo = google_id_token.verify_oauth2_token(id_token, google_requests.Request())
    except ValueError:
        raise HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")

    valid_client_ids = {
        client_id
        for client_id in (
            settings.google_ios_client_id,
            settings.google_ios_dev_client_id,
            settings.google_android_client_id,
            settings.google_web_client_id,
        )
        if client_id
    }
    if not idinfo.get("aud") or idinfo["aud"] not in valid_client_ids:
        raise HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")
    if idinfo.get("iss") not in _VALID_ISSUERS:
        raise HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")
    if not idinfo.get("email_verified"):
        raise HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")

    # Web tokens carry the nonce issued by /google/nonce; native Google SDKs cannot set one, so a
    # token without a nonce claim is accepted as before. When a claim is present it must match
    # the signed cookie and can be used only once.
    token_nonce = idinfo.get("nonce")
    if token_nonce:
        cookie_nonce = nonce_from_cookie(nonce_cookie)
        if (
            not cookie_nonce
            or not secrets.compare_digest(str(token_nonce), cookie_nonce)
            or not consume_nonce(cookie_nonce)
        ):
            raise HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")
    return idinfo, token_nonce
