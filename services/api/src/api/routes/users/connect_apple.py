from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.apple_verify import verify_apple_identity
from api.database import get_async_session
from api.routes.apple.common import no_store, refresh_token_for
from api.routes.users.common import forbid_showcase
from api.services.apple_accounts import ensure_can_link, link_apple
from api.services.apple_pending_logins import create_pending_login
from api.users import User, current_active_user

router = APIRouter()


class ConnectAppleRequest(BaseModel):
    identity_token: str
    nonce: str
    authorization_code: str | None = None


@router.post("/me/apple/connect")
async def connect_apple(
    body: ConnectAppleRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> JSONResponse:
    """Links Sign in with Apple to the signed-in account at once when Apple's verified email is the
    account's email (the rule Google linking uses). Otherwise the login is parked and the person
    proves it is them through POST /me/apple/connect-pending. Idempotent."""
    forbid_showcase(user)
    identity = await verify_apple_identity(body.identity_token, body.nonce)
    # Conflicts are reported before the authorization code is spent on an exchange.
    if await ensure_can_link(session, user, identity.sub):
        return no_store({"status": "connected"})

    refresh_token = await refresh_token_for(body.authorization_code, identity.client_id)
    if identity.email is not None and identity.email == user.email.lower():
        await link_apple(session, user, identity.sub, refresh_token)
        await session.commit()
        return no_store({"status": "connected"})

    token = await create_pending_login(session, identity, None, refresh_token)
    return no_store({"status": "reauth_required", "pending_token": token})
