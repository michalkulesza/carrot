from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi_users.exceptions import InvalidPasswordException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.users.common import PURPOSE_PASSWORD_SET, forbid_showcase, limit_account_code_verify, reauthenticate
from api.stream_guard import kick_user
from api.users import User, UserManager, UserRead, current_active_user, get_user_manager

router = APIRouter()


class ChangePasswordRequest(BaseModel):
    new_password: str
    # Required when the account already has a password.
    current_password: str | None = None
    # Required instead when it doesn't: the code from POST /me/action-code (purpose password_set).
    code: str | None = None


@router.post("/me/password", response_model=UserRead, dependencies=[Depends(limit_account_code_verify)])
async def change_password(
    body: ChangePasswordRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    user_manager: UserManager = Depends(get_user_manager),
) -> User:
    forbid_showcase(user)
    try:
        await user_manager.validate_password(body.new_password, user)
    except InvalidPasswordException as exc:
        raise HTTPException(status_code=400, detail=exc.reason)
    if body.current_password is not None and body.current_password == body.new_password:
        raise HTTPException(status_code=400, detail="PASSWORD_UNCHANGED")

    await reauthenticate(
        session,
        user,
        user_manager.password_helper,
        purpose=PURPOSE_PASSWORD_SET,
        current_password=body.current_password,
        code=body.code,
    )

    user.hashed_password = user_manager.password_helper.hash(body.new_password)
    user.has_password = True
    user.password_changed_at = datetime.utcnow()
    user.token_version += 1
    session.add(user)
    await session.commit()
    kick_user(user.id)
    return user
