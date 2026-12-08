from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from fastapi_users.exceptions import InvalidPasswordException
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.code_flow_limits import limit_code_request, limit_code_verify
from api.config import settings
from api.database import async_session_maker, get_async_session
from api.models import HouseholdInvitation, PendingSignup
from api.routes.households import InvitationOut, pending_invitations_out
from api.services.code_attempts import MAX_CODE_ATTEMPTS, consume_code, record_failed_attempt
from api.services.email import send_verification_code
from api.services.invitations import claim_email_invitations
from api.users import (
    User,
    UserCreate,
    UserManager,
    get_user_manager,
    issue_auth_response,
)

router = APIRouter()

SIGNUP_TOKEN_PURPOSE = "signup"
SIGNUP_TOKEN_LIFETIME = timedelta(hours=24)
RESEND_COOLDOWN = timedelta(seconds=60)


class RequestSignupCodeRequest(BaseModel):
    email: str
    resend: bool = False
    locale: str | None = None


class VerifySignupCodeRequest(BaseModel):
    email: str
    code: str


class CompleteSignupRequest(BaseModel):
    token: str
    password: str | None = None
    nickname: str | None = None


class SignupInvitationsRequest(BaseModel):
    token: str


def _encode_signup_token(email: str) -> str:
    payload = {
        "email": email,
        "purpose": SIGNUP_TOKEN_PURPOSE,
        "exp": datetime.now(timezone.utc) + SIGNUP_TOKEN_LIFETIME,
    }
    return jwt.encode(payload, settings.secret, algorithm="HS256")


def _decode_signup_token(token: str) -> str:
    try:
        payload = jwt.decode(token, settings.secret, algorithms=["HS256"])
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
    if provided_hash != pending.code_hash:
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


async def _issue_token_response(user: User, extra: dict | None = None) -> JSONResponse:
    return await issue_auth_response(user, extra)


# The request-*-code endpoints answer identically whether or not an account exists for the
# email (no enumeration); account-specific outcomes are only revealed once the caller has
# proven control of the inbox by entering the emailed code.
@router.post("/request-signup-code", status_code=200, dependencies=[Depends(limit_code_request)])
async def request_signup_code(body: RequestSignupCodeRequest) -> dict:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        code = await _issue_code(session, email, body.resend)

    if code is None:
        return {"detail": "ok", "code_pending": True}

    await send_verification_code(email, code, body.locale)
    return {"detail": "ok", "code_pending": False}


@router.post("/verify-signup-code", status_code=200, response_model=None, dependencies=[Depends(limit_code_verify)])
async def verify_signup_code(body: VerifySignupCodeRequest) -> dict | JSONResponse:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        await _check_code(session, email, body.code)

        existing_user_result = await session.execute(select(User).where(User.email == email))
        existing_user = existing_user_result.scalar_one_or_none()

    # The code proved control of the inbox, so an existing account (password or Google)
    # is signed straight in, exactly like verify-email-code.
    if existing_user is not None:
        if not existing_user.is_active:
            raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")
        return await _issue_token_response(existing_user, {"status": "signed_in"})

    return {"status": "signup_required", "token": _encode_signup_token(email)}


@router.post("/request-email-code", status_code=200, dependencies=[Depends(limit_code_request)])
async def request_email_code(body: RequestSignupCodeRequest) -> dict:
    email = body.email.lower().strip()

    async with async_session_maker() as session:
        code = await _issue_code(session, email, body.resend)

    if code is None:
        return {"detail": "ok", "code_pending": True}

    await send_verification_code(email, code, body.locale)
    return {"detail": "ok", "code_pending": False}


@router.post("/verify-email-code", status_code=200, dependencies=[Depends(limit_code_verify)])
async def verify_email_code(body: VerifySignupCodeRequest) -> JSONResponse:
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

    return await _issue_token_response(existing_user, {"status": "signed_in"})


@router.post("/complete-signup", status_code=200)
async def complete_signup(
    body: CompleteSignupRequest,
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> JSONResponse:
    email = _decode_signup_token(body.token)

    existing_user = await session.execute(select(User).where(User.email == email))
    if existing_user.scalar_one_or_none() is not None:
        raise HTTPException(status_code=400, detail="ACCOUNT_EXISTS")

    password = body.password or secrets.token_urlsafe(32)

    try:
        user = await user_manager.create(
            UserCreate(email=email, password=password, nickname=body.nickname, is_verified=True)
        )
    except InvalidPasswordException as exc:
        raise HTTPException(status_code=400, detail=exc.reason)

    await session.execute(delete(PendingSignup).where(PendingSignup.email == email))
    await claim_email_invitations(session, user)
    await session.commit()

    return await _issue_token_response(user)


@router.post("/signup-invitations", response_model=list[InvitationOut])
async def signup_invitations(
    body: SignupInvitationsRequest,
    session: AsyncSession = Depends(get_async_session),
) -> list[InvitationOut]:
    email = _decode_signup_token(body.token)

    return await pending_invitations_out(
        session,
        HouseholdInvitation.invited_email == email,
        HouseholdInvitation.invited_user_id.is_(None),
    )
