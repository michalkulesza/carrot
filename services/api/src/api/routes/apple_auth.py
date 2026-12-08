from __future__ import annotations

import asyncio
import hashlib
import hmac
import secrets
from typing import Any

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.services.apple import APPLE_ISSUER, exchange_authorization_code
from api.services.invitations import claim_email_invitations
from api.users import (
    COOKIE_MAX_AGE,
    COOKIE_NAME,
    User,
    UserCreate,
    UserManager,
    get_jwt_strategy,
    get_user_manager,
)

router = APIRouter()

_jwks_client = jwt.PyJWKClient(f"{APPLE_ISSUER}/auth/keys", cache_keys=True)


class AppleLoginRequest(BaseModel):
    identity_token: str
    nonce: str
    authorization_code: str | None = None
    full_name: str | None = None


def _as_bool(value: Any) -> bool:
    if isinstance(value, str):
        return value.strip().lower() == "true"
    return bool(value)


async def _verify_identity_token(identity_token: str, raw_nonce: str) -> dict[str, Any]:
    try:
        signing_key = await asyncio.to_thread(_jwks_client.get_signing_key_from_jwt, identity_token)
        claims = jwt.decode(
            identity_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=[b for b in (settings.apple_bundle_id, settings.apple_dev_bundle_id) if b],
            issuer=APPLE_ISSUER,
            options={"require": ["exp", "iss", "aud", "sub"]},
        )
    except jwt.PyJWTError:
        raise HTTPException(status_code=400, detail="APPLE_TOKEN_INVALID")

    expected_nonce = hashlib.sha256(raw_nonce.encode()).hexdigest()
    token_nonce = str(claims.get("nonce") or "")
    if not hmac.compare_digest(expected_nonce, token_nonce):
        raise HTTPException(status_code=400, detail="APPLE_TOKEN_INVALID")

    return claims


async def _find_user(session: AsyncSession, sub: str, email: str | None) -> tuple[User | None, bool]:
    by_sub = await session.execute(select(User).where(User.apple_sub == sub))
    user = by_sub.scalar_one_or_none()
    if user is not None or email is None:
        return user, False

    by_email = await session.execute(select(User).where(User.email == email))
    user = by_email.scalar_one_or_none()
    return user, user is not None


async def _resolve_user(
    session: AsyncSession,
    user_manager: UserManager,
    body: AppleLoginRequest,
    sub: str,
    email: str | None,
) -> tuple[User, bool]:
    user, needs_link = await _find_user(session, sub, email)
    if user is not None:
        if needs_link:
            user.apple_sub = sub
            await session.commit()
        return user, False

    if email is None:
        raise HTTPException(status_code=400, detail="APPLE_EMAIL_MISSING")

    user = await user_manager.create(
        UserCreate(
            email=email,
            password=secrets.token_urlsafe(32),
            nickname=body.full_name or None,
            is_verified=True,
        )
    )
    user.apple_sub = sub
    await claim_email_invitations(session, user)
    await session.commit()
    return user, True


@router.post("/apple", status_code=200)
async def apple_login(
    body: AppleLoginRequest,
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> JSONResponse:
    claims = await _verify_identity_token(body.identity_token, body.nonce)

    sub = claims["sub"]
    raw_email = claims.get("email")
    email = raw_email.lower() if raw_email and _as_bool(claims.get("email_verified")) else None

    try:
        user, is_new_user = await _resolve_user(session, user_manager, body, sub, email)
    except IntegrityError:
        await session.rollback()
        user, needs_link = await _find_user(session, sub, email)
        if user is None:
            raise HTTPException(status_code=400, detail="APPLE_EMAIL_MISSING")
        if needs_link:
            user.apple_sub = sub
            await session.commit()
        is_new_user = False

    if not user.is_active:
        raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")

    if body.authorization_code:
        refresh_token = await exchange_authorization_code(body.authorization_code, claims["aud"])
        if refresh_token:
            user.apple_refresh_token = refresh_token
            await session.commit()

    access_token = await get_jwt_strategy().write_token(user)
    response = JSONResponse({"access_token": access_token, "token_type": "bearer", "is_new_user": is_new_user})
    response.set_cookie(
        key=COOKIE_NAME,
        value=access_token,
        max_age=COOKIE_MAX_AGE,
        secure=False,
        httponly=True,
        samesite="lax",
    )
    return response
