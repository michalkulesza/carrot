from __future__ import annotations

import hashlib
from datetime import datetime

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, select

from api.database import async_session_maker
from api.models import VerificationCode
from api.services.invitations import claim_email_invitations
from api.users import User

router = APIRouter()


class VerifyCodeRequest(BaseModel):
    email: str
    code: str


@router.post("/verify-code", status_code=200)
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

        if vc is None or vc.attempts >= 5:
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        provided_hash = hashlib.sha256(body.code.strip().encode()).hexdigest()
        if provided_hash != vc.code_hash:
            vc.attempts += 1
            if vc.attempts >= 5:
                await session.execute(
                    delete(VerificationCode).where(VerificationCode.id == vc.id)
                )
            else:
                session.add(vc)
            await session.commit()
            raise HTTPException(status_code=400, detail="Invalid or expired code")

        user.is_verified = True
        session.add(user)
        await session.execute(
            delete(VerificationCode).where(VerificationCode.user_id == user.id)
        )
        await claim_email_invitations(session, user)
        await session.commit()

    return {"detail": "Email verified"}
