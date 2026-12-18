from __future__ import annotations

from datetime import timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.bearer_session import bearer_signed_in_at
from api.database import get_async_session
from api.models import PendingAppleLogin
from api.routes.apple.common import no_store
from api.routes.users.common import PURPOSE_APPLE_LINK, forbid_showcase, limit_account_code_verify, reauthenticate
from api.services.apple_accounts import ensure_can_link, link_apple
from api.services.apple_pending_logins import decrypt_refresh_token, lock_pending_login
from api.users import User, UserManager, current_active_user, get_user_manager

router = APIRouter()

# Only the bearer header says when a session began; a cookie next to it proves nothing.
_bearer_header = HTTPBearer(auto_error=False)


class ConnectPendingAppleRequest(BaseModel):
    pending_token: str = Field(max_length=128)
    current_password: str | None = None
    code: str | None = None


def _signed_in_after(signed_in_at: float | None, created_at) -> bool:
    return signed_in_at is not None and int(signed_in_at) >= int(created_at.replace(tzinfo=timezone.utc).timestamp())


async def _locked_row(session: AsyncSession, token: str) -> PendingAppleLogin:
    row = await lock_pending_login(session, token)
    if row is None:
        raise HTTPException(status_code=400, detail="APPLE_PENDING_INVALID")
    return row


@router.post("/me/apple/connect-pending", dependencies=[Depends(limit_account_code_verify)])
async def connect_pending_apple(
    body: ConnectPendingAppleRequest,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_header),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> JSONResponse:
    """Links the Apple ID of a pending login to the signed-in account. The session must have started
    after the Apple login (the person just signed in) or the person proves it with the password or
    an emailed code, so a stolen session alone can't add an Apple ID. A failed attempt leaves the
    pending login usable. Never answers 401: the clients sign out on it."""
    forbid_showcase(user)
    row = await _locked_row(session, body.pending_token)
    sub, created_at = row.apple_sub, row.created_at
    already_linked = await ensure_can_link(session, user, sub)

    signed_in_at = bearer_signed_in_at(credentials.credentials if credentials else None, user)
    if not already_linked and not _signed_in_after(signed_in_at, created_at):
        if not (body.current_password or body.code):
            raise HTTPException(status_code=403, detail="APPLE_REAUTH_REQUIRED")
        await reauthenticate(
            session,
            user,
            user_manager.password_helper,
            purpose=PURPOSE_APPLE_LINK,
            current_password=body.current_password,
            code=body.code,
        )
        # A wrong code commits its failed attempt, which also releases the row lock.
        row = await _locked_row(session, body.pending_token)

    if not already_linked:
        await link_apple(session, user, sub, decrypt_refresh_token(row, body.pending_token))
    await session.execute(delete(PendingAppleLogin).where(PendingAppleLogin.id == row.id))
    await session.commit()
    return no_store({"status": "connected"})
