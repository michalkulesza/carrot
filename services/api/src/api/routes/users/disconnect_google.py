from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.users.common import forbid_showcase
from api.stream_guard import kick_user
from api.users import User, UserRead, current_active_user

router = APIRouter()


@router.post("/me/google/disconnect", response_model=UserRead)
async def disconnect_google(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> User:
    """Unlinks Google sign-in. Idempotent; refused while it is the account's only way to sign in."""
    forbid_showcase(user)
    if not user.google_account:
        return user
    if not (user.has_password or user.apple_sub):
        raise HTTPException(status_code=409, detail="LAST_SIGN_IN_METHOD")
    user.google_account = False
    user.google_disconnected = True
    user.token_version += 1
    session.add(user)
    await session.commit()
    kick_user(user.id)
    return user
