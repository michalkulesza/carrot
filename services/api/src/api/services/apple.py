import logging
import time

import httpx
import jwt

from api.config import settings

logger = logging.getLogger(__name__)

APPLE_ISSUER = "https://appleid.apple.com"
APPLE_TOKEN_URL = f"{APPLE_ISSUER}/auth/token"
APPLE_REVOKE_URL = f"{APPLE_ISSUER}/auth/revoke"
_CLIENT_SECRET_LIFETIME_SECONDS = 300
_HTTP_TIMEOUT_SECONDS = 10


def build_client_secret(client_id: str | None = None) -> str:
    now = int(time.time())
    private_key = settings.apple_private_key.replace("\\n", "\n")
    return jwt.encode(
        {
            "iss": settings.apple_team_id,
            "iat": now,
            "exp": now + _CLIENT_SECRET_LIFETIME_SECONDS,
            "aud": APPLE_ISSUER,
            "sub": client_id or settings.apple_bundle_id,
        },
        private_key,
        algorithm="ES256",
        headers={"kid": settings.apple_key_id},
    )


async def exchange_authorization_code(authorization_code: str, client_id: str | None = None) -> str | None:
    if not settings.apple_revocation_configured:
        return None

    try:
        data = {
            "client_id": client_id or settings.apple_bundle_id,
            "client_secret": build_client_secret(client_id),
            "code": authorization_code,
            "grant_type": "authorization_code",
        }
        async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT_SECONDS) as client:
            response = await client.post(APPLE_TOKEN_URL, data=data)
        response.raise_for_status()
        return response.json().get("refresh_token")
    except Exception as exc:
        logger.warning("Apple authorization code exchange failed: %s", exc)
        return None


async def revoke_apple_refresh_token(refresh_token: str | None) -> None:
    if not refresh_token or not settings.apple_revocation_configured:
        return

    try:
        data = {
            "client_id": settings.apple_bundle_id,
            "client_secret": build_client_secret(),
            "token": refresh_token,
            "token_type_hint": "refresh_token",
        }
        async with httpx.AsyncClient(timeout=_HTTP_TIMEOUT_SECONDS) as client:
            response = await client.post(APPLE_REVOKE_URL, data=data)
        response.raise_for_status()
    except Exception as exc:
        logger.warning("Apple token revocation failed: %s", exc)
