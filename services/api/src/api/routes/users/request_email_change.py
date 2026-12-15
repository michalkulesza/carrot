from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.users.common import (
    PURPOSE_EMAIL_CHANGE,
    PURPOSE_EMAIL_CHANGE_CURRENT,
    forbid_showcase,
    issue_code,
    limit_account_code_request,
    user_language,
    verify_current_password,
)
from api.services.email import send_account_action_code
from api.users import User, UserManager, current_active_user, get_user_manager

router = APIRouter()


class RequestEmailChangeRequest(BaseModel):
    new_email: EmailStr
    current_password: str | None = None


class RequestEmailChangeResponse(BaseModel):
    detail: str = "ok"
    # Accounts without a password also approve the change with a code sent to the current address.
    requires_current_email_code: bool


@router.post("/me/email/request", response_model=RequestEmailChangeResponse, dependencies=[Depends(limit_account_code_request)])
async def request_email_change(
    body: RequestEmailChangeRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> RequestEmailChangeResponse:
    """Emails a code to the new address. The answer is identical whether or not that address already
    belongs to another account (no enumeration); in that case no code is sent."""
    forbid_showcase(user)
    new_email = str(body.new_email).lower().strip()
    if new_email == user.email.lower():
        raise HTTPException(status_code=400, detail="EMAIL_UNCHANGED")

    if user.has_password:
        verify_current_password(user, body.current_password, user_manager.password_helper)

    response = RequestEmailChangeResponse(requires_current_email_code=not user.has_password)
    taken = await session.scalar(select(User.id).where(func.lower(User.email) == new_email, User.id != user.id))
    if taken is not None:
        return response

    language = await user_language(session, user.id)
    new_code = await issue_code(session, user.id, PURPOSE_EMAIL_CHANGE, new_email)
    if new_code is not None:
        await send_account_action_code(new_email, new_code, PURPOSE_EMAIL_CHANGE, language)
    if not user.has_password:
        current_code = await issue_code(session, user.id, PURPOSE_EMAIL_CHANGE_CURRENT)
        if current_code is not None:
            await send_account_action_code(user.email, current_code, PURPOSE_EMAIL_CHANGE_CURRENT, language)
    return response
