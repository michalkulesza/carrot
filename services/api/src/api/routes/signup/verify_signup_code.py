from __future__ import annotations

from fastapi import APIRouter

from api.database import async_session_maker
from api.routes.signup.common import VerifySignupCodeRequest, _check_code, _encode_signup_token

router = APIRouter()


@router.post("/verify-signup-code", status_code=200)
async def verify_signup_code(body: VerifySignupCodeRequest) -> dict:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        await _check_code(session, email, body.code)

    return {"token": _encode_signup_token(email)}
