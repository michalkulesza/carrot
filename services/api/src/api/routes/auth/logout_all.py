from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_cookie import clear_auth_cookie
from api.database import get_async_session
from api.stream_guard import kick_user
from api.users import SHOWCASE_EMAIL, User, current_active_user

router = APIRouter()


@router.post("/logout-all", status_code=204)
async def logout_all(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> Response:
    """Signs this account out on every device: bumping token_version invalidates every issued token
    (cookie and bearer). Repeating the call is harmless; a stale token simply gets a 401."""
    if user.email != SHOWCASE_EMAIL:  # the shared demo account must not log out its other visitors
        await session.execute(update(User).where(User.id == user.id).values(token_version=User.token_version + 1))
        await session.commit()
        kick_user(user.id)
    return clear_auth_cookie(Response(status_code=204))
