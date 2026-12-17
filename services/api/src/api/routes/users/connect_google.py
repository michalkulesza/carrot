from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.google_nonce import COOKIE_NAME as NONCE_COOKIE_NAME
from api.google_nonce import clear_nonce_cookie
from api.google_verify import verify_google_identity
from api.routes.users.common import forbid_showcase
from api.users import User, UserRead, current_active_user

router = APIRouter()


class ConnectGoogleRequest(BaseModel):
    id_token: str


@router.post("/me/google/connect", response_model=UserRead)
async def connect_google(
    body: ConnectGoogleRequest,
    response: Response,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    nonce_cookie: Annotated[str | None, Cookie(alias=NONCE_COOKIE_NAME)] = None,
) -> User:
    """Links Google sign-in to the signed-in account (and lifts an earlier explicit disconnect).
    The Google account's verified email must be the account's email. Idempotent."""
    forbid_showcase(user)
    idinfo, token_nonce = verify_google_identity(body.id_token, nonce_cookie)
    if str(idinfo.get("email", "")).lower() != user.email.lower():
        raise HTTPException(status_code=400, detail="GOOGLE_EMAIL_MISMATCH")

    if not user.google_account or user.google_disconnected:
        user.google_account = True
        user.google_disconnected = False
        session.add(user)
        await session.commit()

    if token_nonce:
        clear_nonce_cookie(response)
    return user
