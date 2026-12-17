from __future__ import annotations

import hashlib
import hmac
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select

from api.code_flow_limits import limit_code_verify
from api.database import async_session_maker
from api.models import VerificationCode
from api.services.code_attempts import MAX_CODE_ATTEMPTS, consume_code, record_failed_attempt
from api.services.invitations import claim_email_invitations
from api.users import User

router = APIRouter()


class VerifyCodeRequest(BaseModel):
    email: str
    code: str


@router.post("/verify-code", status_code=200, dependencies=[Depends(limit_code_verify)])
async def verify_code(body: VerifyCodeRequest) -> dict:
    async with async_session_maker() as session:
        user_result = await session.execute(
            select(User).where(User.email == body.email.lower().strip())
        )
        user = user_result.scalar_one_or_none()
        if user is None:
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        code_result = await session.execute(
            select(VerificationCode)
            .where(VerificationCode.user_id == user.id)
            .where(VerificationCode.expires_at > datetime.utcnow())
            .order_by(VerificationCode.created_at.desc())
            .limit(1)
        )
        vc = code_result.scalar_one_or_none()

        if vc is None or vc.attempts >= MAX_CODE_ATTEMPTS:
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        provided_hash = hashlib.sha256(body.code.strip().encode()).hexdigest()
        if not hmac.compare_digest(provided_hash, vc.code_hash):
            attempts = await record_failed_attempt(session, VerificationCode, vc.id)
            if attempts is not None and attempts >= MAX_CODE_ATTEMPTS:
                await session.execute(
                    delete(VerificationCode).where(VerificationCode.id == vc.id)
                )
            await session.commit()
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        if not await consume_code(session, VerificationCode, vc.id):
            await session.rollback()
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        user.is_verified = True
        session.add(user)
        await session.execute(
            delete(VerificationCode).where(VerificationCode.user_id == user.id)
        )
        await claim_email_invitations(session, user)
        await session.commit()

    return {"detail": "Email verified"}
