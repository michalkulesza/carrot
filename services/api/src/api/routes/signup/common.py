from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api import signing_keys
from api.models import PendingSignup
from api.services.code_attempts import MAX_CODE_ATTEMPTS, consume_code, record_failed_attempt
from api.users import User, issue_auth_response

SIGNUP_TOKEN_PURPOSE = "signup"
SIGNUP_TOKEN_LIFETIME = timedelta(hours=24)
RESEND_COOLDOWN = timedelta(seconds=60)


class RequestSignupCodeRequest(BaseModel):
    email: str = Field(max_length=320)
    resend: bool = False
    locale: str | None = Field(default=None, max_length=16)


class VerifySignupCodeRequest(BaseModel):
    email: str = Field(max_length=320)
    code: str = Field(max_length=16)


def _encode_signup_token(email: str) -> str:
    payload = {
        "email": email,
        "purpose": SIGNUP_TOKEN_PURPOSE,
        "exp": datetime.now(timezone.utc) + SIGNUP_TOKEN_LIFETIME,
    }
    return jwt.encode(payload, signing_keys.derive_key(signing_keys.SIGNUP), algorithm="HS256")


def _decode_signup_token(token: str) -> str:
    try:
        payload = jwt.decode(token, signing_keys.derive_key(signing_keys.SIGNUP), algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status_code=400, detail="SIGNUP_TOKEN_INVALID")
    if payload.get("purpose") != SIGNUP_TOKEN_PURPOSE:
        raise HTTPException(status_code=400, detail="SIGNUP_TOKEN_INVALID")
    return payload["email"]


async def _issue_code(session: AsyncSession, email: str, resend: bool) -> str | None:
    latest_result = await session.execute(select(PendingSignup).where(PendingSignup.email == email))
    latest = latest_result.scalar_one_or_none()
    now = datetime.utcnow()

    is_usable = (
        latest is not None
        and latest.expires_at > now
        and latest.attempts < MAX_CODE_ATTEMPTS
    )
    if is_usable:
        in_cooldown = latest.created_at + RESEND_COOLDOWN > now
        if not resend or in_cooldown:
            return None

    await session.execute(delete(PendingSignup).where(PendingSignup.email == email))

    code = "".join(secrets.choice("0123456789") for _ in range(6))
    code_hash = hashlib.sha256(code.encode()).hexdigest()
    session.add(PendingSignup(
        email=email,
        code_hash=code_hash,
        expires_at=datetime.utcnow() + timedelta(minutes=15),
    ))
    await session.commit()
    return code


async def _check_code(session: AsyncSession, email: str, code: str) -> None:
    result = await session.execute(select(PendingSignup).where(PendingSignup.email == email))
    pending = result.scalar_one_or_none()

    if pending is None:
        raise HTTPException(status_code=400, detail="SIGNUP_CODE_INVALID")
    if pending.expires_at <= datetime.utcnow():
        raise HTTPException(status_code=400, detail="SIGNUP_CODE_EXPIRED")
    if pending.attempts >= MAX_CODE_ATTEMPTS:
        raise HTTPException(status_code=400, detail="SIGNUP_CODE_TOO_MANY_ATTEMPTS")

    provided_hash = hashlib.sha256(code.strip().encode()).hexdigest()
    if not hmac.compare_digest(provided_hash, pending.code_hash):
        attempts = await record_failed_attempt(session, PendingSignup, pending.id)
        await session.commit()
        if attempts is None or attempts >= MAX_CODE_ATTEMPTS:
            raise HTTPException(status_code=400, detail="SIGNUP_CODE_TOO_MANY_ATTEMPTS")
        raise HTTPException(status_code=400, detail="SIGNUP_CODE_INVALID")

    # Single use: only one concurrent correct submission gets to redeem the code.
    if not await consume_code(session, PendingSignup, pending.id):
        await session.rollback()
        raise HTTPException(status_code=400, detail="SIGNUP_CODE_INVALID")
    await session.commit()


async def _issue_token_response(user: User, request: Request, extra: dict | None = None) -> JSONResponse:
    return await issue_auth_response(user, request, extra)
