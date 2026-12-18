from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.users.common import (
    PURPOSE_ACCOUNT_DELETE,
    PURPOSE_APPLE_LINK,
    PURPOSE_PASSWORD_SET,
    forbid_showcase,
    issue_code,
    limit_account_code_request,
    user_language,
)
from api.services.email import send_account_action_code
from api.users import User, current_active_user

router = APIRouter()

_PURPOSES = {
    "password_set": PURPOSE_PASSWORD_SET,
    "account_delete": PURPOSE_ACCOUNT_DELETE,
    "apple_link": PURPOSE_APPLE_LINK,
}


class RequestActionCodeRequest(BaseModel):
    purpose: Literal["password_set", "account_delete", "apple_link"]


@router.post("/me/action-code", status_code=200, dependencies=[Depends(limit_account_code_request)])
async def request_action_code(
    body: RequestActionCodeRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    """Emails a re-authentication code to the address on file, for accounts that have no password to
    confirm with. Accounts with a password must use it, so a compromised inbox alone can't skip it."""
    forbid_showcase(user)
    if user.has_password:
        raise HTTPException(status_code=400, detail="USE_PASSWORD")
    purpose = _PURPOSES[body.purpose]
    code = await issue_code(session, user.id, purpose)
    if code is not None:
        await send_account_action_code(user.email, code, purpose, await user_language(session, user.id))
    return {"detail": "ok"}
