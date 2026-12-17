from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import VerificationCode
from api.routes.users.common import (
    PURPOSE_EMAIL_CHANGE,
    PURPOSE_EMAIL_CHANGE_CURRENT,
    check_code,
    forbid_showcase,
    limit_account_code_verify,
    load_code,
    use_up_code,
    user_language,
)
from api.services.email import send_email_changed_notice
from api.stream_guard import kick_user
from api.users import User, UserRead, current_active_user

router = APIRouter()


class ConfirmEmailChangeRequest(BaseModel):
    new_email: EmailStr
    code: str
    current_email_code: str | None = None


@router.post("/me/email/confirm", response_model=UserRead, dependencies=[Depends(limit_account_code_verify)])
async def confirm_email_change(
    body: ConfirmEmailChangeRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    forbid_showcase(user)
    new_email = str(body.new_email).lower().strip()
    old_email = user.email

    # Both codes are validated before either is used up, so one typo doesn't burn the other.
    new_row = await check_code(session, await load_code(session, user.id, PURPOSE_EMAIL_CHANGE, new_email), body.code)
    current_row = None
    if not user.has_password:
        current_row = await check_code(
            session, await load_code(session, user.id, PURPOSE_EMAIL_CHANGE_CURRENT), body.current_email_code
        )
    await use_up_code(session, new_row)
    if current_row is not None:
        await use_up_code(session, current_row)

    taken = await session.scalar(select(User.id).where(func.lower(User.email) == new_email, User.id != user.id))
    if taken is not None:
        await session.rollback()
        raise HTTPException(status_code=409, detail="EMAIL_UNAVAILABLE")

    language = await user_language(session, user.id)
    user.email = new_email
    user.is_verified = True  # the code proved control of the new inbox
    # Google sign-in matches by email, so it no longer reaches this account.
    user.google_account = False
    user.token_version += 1
    session.add(user)
    await session.execute(delete(VerificationCode).where(VerificationCode.user_id == user.id))
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="EMAIL_UNAVAILABLE")

    kick_user(user.id)
    await send_email_changed_notice(old_email, new_email, language)
    return user
