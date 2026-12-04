from __future__ import annotations

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from api.database import async_session_maker
from api.routes.signup.common import RequestSignupCodeRequest, _issue_code
from api.services.email import send_verification_code
from api.users import User

router = APIRouter()


@router.post("/request-email-code", status_code=200)
async def request_email_code(body: RequestSignupCodeRequest) -> dict:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        existing_user_result = await session.execute(select(User).where(User.email == email))
        existing_user = existing_user_result.scalar_one_or_none()
        if existing_user is not None and not existing_user.is_active:
            raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")

        code = await _issue_code(session, email, body.resend)

    account_exists = existing_user is not None
    if code is None:
        return {"detail": "ok", "code_pending": True, "account_exists": account_exists}

    await send_verification_code(email, code, body.locale)
    return {"detail": "ok", "code_pending": False, "account_exists": account_exists}
