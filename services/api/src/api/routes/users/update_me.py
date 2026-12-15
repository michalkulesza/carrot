from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from api.users import User, UserManager, UserRead, UserUpdate, current_active_user, get_user_manager

router = APIRouter()


@router.patch("/me", response_model=UserRead)
async def update_me(
    user_update: UserUpdate,
    user: User = Depends(current_active_user),
    user_manager: UserManager = Depends(get_user_manager),
) -> User:
    """Profile fields only (nickname). The sign-in credentials have their own re-authenticated
    endpoints, so a stolen session can't swap them here."""
    if user_update.email is not None or user_update.password is not None:
        raise HTTPException(status_code=400, detail="USE_ACCOUNT_ENDPOINTS")
    if "nickname" not in user_update.model_fields_set:
        return user
    return await user_manager.update(UserUpdate(nickname=user_update.nickname), user, safe=True)
