from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi_users.exceptions import UserAlreadyExists
from pydantic import BaseModel, Field
from sqlalchemy import delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import PendingAppleLogin
from api.services.apple_accounts import create_apple_user, find_user_by_email, find_user_by_sub
from api.services.apple_pending_logins import decrypt_refresh_token, lock_pending_login
from api.users import User, UserManager, get_user_manager, issue_auth_response

router = APIRouter()


class CompleteAppleSignupRequest(BaseModel):
    pending_token: str = Field(max_length=128)


async def _sign_in_existing(
    session: AsyncSession, request: Request, user: User, pending_id
) -> JSONResponse:
    await session.execute(delete(PendingAppleLogin).where(PendingAppleLogin.id == pending_id))
    await session.commit()
    if not user.is_active:
        raise HTTPException(status_code=400, detail="LOGIN_BAD_CREDENTIALS")
    return await issue_auth_response(user, request, {"is_new_user": False})


@router.post("/apple/complete-signup", status_code=200)
async def complete_apple_signup(
    body: CompleteAppleSignupRequest,
    request: Request,
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> JSONResponse:
    """Creates the account for a pending Apple login the person chose to create. Never attaches to an
    existing account by email: only the Apple ID itself, or the verified-email rule of POST /apple."""
    row = await lock_pending_login(session, body.pending_token)
    if row is None:
        raise HTTPException(status_code=400, detail="APPLE_PENDING_INVALID")
    # Read before any commit, which would otherwise leave the row's attributes to be reloaded.
    pending_id, sub, email, full_name = row.id, row.apple_sub, row.email, row.full_name
    refresh_token = decrypt_refresh_token(row, body.pending_token)

    existing = await find_user_by_sub(session, sub)
    if existing is not None:
        return await _sign_in_existing(session, request, existing, pending_id)
    if email is None:
        raise HTTPException(status_code=400, detail="APPLE_EMAIL_MISSING")
    if await find_user_by_email(session, email) is not None:
        raise HTTPException(status_code=409, detail="ACCOUNT_EXISTS")

    # user_manager.create commits the shared session, so the row goes in the same transaction.
    await session.execute(delete(PendingAppleLogin).where(PendingAppleLogin.id == pending_id))
    try:
        user = await create_apple_user(session, user_manager, sub, email, full_name, refresh_token)
    except (IntegrityError, UserAlreadyExists):
        await session.rollback()
        existing = await find_user_by_sub(session, sub)
        if existing is None:
            raise HTTPException(status_code=409, detail="ACCOUNT_EXISTS")
        return await _sign_in_existing(session, request, existing, pending_id)
    return await issue_auth_response(user, request, {"is_new_user": True})
