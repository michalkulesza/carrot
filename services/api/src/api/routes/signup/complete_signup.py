from __future__ import annotations

import secrets

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi_users.exceptions import InvalidPasswordException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import PendingSignup
from api.routes.signup.common import _decode_signup_token, _issue_token_response
from api.services.invitations import claim_email_invitations
from api.users import User, UserCreate, UserManager, get_user_manager

router = APIRouter()


class CompleteSignupRequest(BaseModel):
    token: str = Field(max_length=4096)
    password: str | None = Field(default=None, max_length=256)
    nickname: str | None = Field(default=None, max_length=50)


@router.post("/complete-signup", status_code=200)
async def complete_signup(
    body: CompleteSignupRequest,
    request: Request,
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
            UserCreate(
                email=email,
                password=password,
                nickname=body.nickname,
                is_verified=True,
                has_password=bool(body.password),
            )
        )
    except InvalidPasswordException as exc:
        raise HTTPException(status_code=400, detail=exc.reason)

    await session.execute(delete(PendingSignup).where(PendingSignup.email == email))
    await claim_email_invitations(session, user)
    await session.commit()

    return await _issue_token_response(user, request)
