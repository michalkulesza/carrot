"""Verification of Google ID tokens, shared by Google sign-in and "connect Google" in Settings."""

from __future__ import annotations

import logging
import secrets

from fastapi import HTTPException
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from api.config import settings
from api.google_nonce import consume_nonce, nonce_from_cookie

log = logging.getLogger(__name__)

_VALID_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


def _invalid(reason: str) -> HTTPException:
    """The client only sees GOOGLE_TOKEN_INVALID. `reason` goes to the log, so it must be a fixed
    string or an exception class name, never a claim, token or exception message."""
    log.warning("Google token rejected: %s", reason)
    return HTTPException(status_code=400, detail="GOOGLE_TOKEN_INVALID")


def _check_web_nonce(token_nonce: str, nonce_cookie: str | None) -> None:
    cookie_nonce = nonce_from_cookie(nonce_cookie)
    if not cookie_nonce:
        raise _invalid("nonce_cookie_missing_or_invalid")
    if not secrets.compare_digest(token_nonce.encode(), cookie_nonce.encode()):
        raise _invalid("nonce_mismatch")
    if not consume_nonce(cookie_nonce):
        raise _invalid("nonce_reused")


def verify_google_identity(id_token: str, nonce_cookie: str | None) -> tuple[dict, str | None]:
    """Validates the token and returns (claims, web nonce that was checked and used up, or None).
    Raises GOOGLE_TOKEN_INVALID."""
    try:
        idinfo = google_id_token.verify_oauth2_token(id_token, google_requests.Request())
    except ValueError as exc:
        raise _invalid(f"verification_failed:{type(exc).__name__}")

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
        raise _invalid("unknown_audience")
    # `azp` is the client that asked for the token. `aud` can't identify it: the native SDKs are
    # configured with the web client id too, so their tokens may carry that as the audience.
    requesting_client = idinfo.get("azp", idinfo["aud"])
    if requesting_client not in valid_client_ids:
        raise _invalid("unknown_authorized_party")
    if idinfo.get("iss") not in _VALID_ISSUERS:
        raise _invalid("unknown_issuer")
    if not idinfo.get("email_verified"):
        raise _invalid("email_not_verified")

    # The iOS SDK puts a nonce of its own in every token and never tells us its value, so a nonce
    # only means something when the web client asked for the token: then it is the one issued by
    # /google/nonce, must match the signed cookie and can be used only once.
    token_nonce = idinfo.get("nonce")
    if requesting_client != settings.google_web_client_id or not token_nonce:
        return idinfo, None
    _check_web_nonce(str(token_nonce), nonce_cookie)
    return idinfo, token_nonce
