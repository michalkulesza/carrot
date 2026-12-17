from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import delete, select

from api.code_flow_limits import limit_code_verify
from api.database import async_session_maker
from api.models import PendingSignup
from api.routes.signup.common import (
    VerifySignupCodeRequest,
    _check_code,
    _encode_signup_token,
    _issue_token_response,
)
from api.users import User

router = APIRouter()


@router.post("/verify-email-code", status_code=200, dependencies=[Depends(limit_code_verify)])
async def verify_email_code(body: VerifySignupCodeRequest, request: Request) -> JSONResponse:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        await _check_code(session, email, body.code)

        existing_user_result = await session.execute(select(User).where(User.email == email))
        existing_user = existing_user_result.scalar_one_or_none()
        if existing_user is None:
            return JSONResponse({"status": "signup_required", "token": _encode_signup_token(email)})
        if not existing_user.is_active:
            raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")

        await session.execute(delete(PendingSignup).where(PendingSignup.email == email))
        await session.commit()

    return await _issue_token_response(existing_user, request, {"status": "signed_in"})
