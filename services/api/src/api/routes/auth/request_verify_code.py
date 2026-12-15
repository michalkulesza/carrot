from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import delete, select

from api.code_flow_limits import limit_code_request
from api.database import async_session_maker
from api.models import UserPreferences, VerificationCode
from api.services.email import send_verification_code
from api.users import User

router = APIRouter()


class RequestVerifyCodeRequest(BaseModel):
    email: str


@router.post("/request-verify-code", status_code=200, dependencies=[Depends(limit_code_request)])
async def request_verify_code(body: RequestVerifyCodeRequest) -> dict:
    async with async_session_maker() as session:
        user_result = await session.execute(
            select(User).where(User.email == body.email.lower().strip())
        )
        user = user_result.scalar_one_or_none()

        if user is None or user.is_verified:
            return {"detail": "ok"}

        latest_result = await session.execute(
            select(VerificationCode)
            .where(VerificationCode.user_id == user.id)
            .order_by(VerificationCode.created_at.desc())
            .limit(1)
        )
        latest = latest_result.scalar_one_or_none()

        if latest and latest.created_at + timedelta(seconds=60) > datetime.utcnow():
            return {"detail": "ok"}

        await session.execute(
            delete(VerificationCode).where(VerificationCode.user_id == user.id)
        )

        code = "".join(secrets.choice("0123456789") for _ in range(6))
        code_hash = hashlib.sha256(code.encode()).hexdigest()
        session.add(VerificationCode(
            user_id=user.id,
            code_hash=code_hash,
            expires_at=datetime.utcnow() + timedelta(minutes=15),
        ))
        language = await session.scalar(
            select(UserPreferences.language).where(UserPreferences.user_id == user.id)
        )
        await session.commit()

    await send_verification_code(body.email.lower().strip(), code, language)
    return {"detail": "ok"}
