from __future__ import annotations

from fastapi import APIRouter, Depends

from api.code_flow_limits import limit_code_request
from api.database import async_session_maker
from api.routes.signup.common import RequestSignupCodeRequest, _issue_code
from api.services.email import send_verification_code

router = APIRouter()


@router.post("/request-email-code", status_code=200, dependencies=[Depends(limit_code_request)])
async def request_email_code(body: RequestSignupCodeRequest) -> dict:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        code = await _issue_code(session, email, body.resend)

    if code is None:
        return {"detail": "ok", "code_pending": True}

    await send_verification_code(email, code, body.locale)
    return {"detail": "ok", "code_pending": False}
