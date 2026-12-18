from __future__ import annotations

from fastapi.responses import JSONResponse

from api.services.apple import exchange_authorization_code


async def refresh_token_for(authorization_code: str | None, client_id: str) -> str | None:
    """The Apple refresh token (needed to revoke access when the account is deleted), if there is a code."""
    return await exchange_authorization_code(authorization_code, client_id) if authorization_code else None


def no_store(body: dict) -> JSONResponse:
    return JSONResponse(body, headers={"Cache-Control": "no-store"})
