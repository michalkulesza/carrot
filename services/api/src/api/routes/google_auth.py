from __future__ import annotations

import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.google_nonce import COOKIE_NAME as NONCE_COOKIE_NAME
from api.google_nonce import clear_nonce_cookie
from api.google_verify import verify_google_identity
from api.services.invitations import claim_email_invitations
from api.users import (
    User,
    UserCreate,
    UserManager,
    get_user_manager,
    issue_auth_response,
)

router = APIRouter()

class GoogleLoginRequest(BaseModel):
    id_token: str


@router.post("/google", status_code=200)
async def google_login(
    body: GoogleLoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
    nonce_cookie: Annotated[str | None, Cookie(alias=NONCE_COOKIE_NAME)] = None,
) -> JSONResponse:
    idinfo, token_nonce = verify_google_identity(body.id_token, nonce_cookie)

    email = idinfo["email"].lower()

    existing_user = await session.execute(select(User).where(User.email == email))
    user = existing_user.scalar_one_or_none()

    if user is not None and user.google_disconnected:
        # The user explicitly unlinked Google: the verified email alone must not sign them back in.
        raise HTTPException(status_code=403, detail="GOOGLE_DISCONNECTED")

    is_new_user = user is None
    if user is None:
        user = await user_manager.create(
            UserCreate(
                email=email,
                password=secrets.token_urlsafe(32),
                nickname=idinfo.get("name"),
                is_verified=True,
                google_account=True,
            )
        )
        await claim_email_invitations(session, user)
        await session.commit()

    response = await issue_auth_response(user, request, {"is_new_user": is_new_user})
    if token_nonce:
        clear_nonce_cookie(response)
    return response
