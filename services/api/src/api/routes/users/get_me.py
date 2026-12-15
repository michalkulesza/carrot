from __future__ import annotations

from fastapi import APIRouter, Depends

from api.users import User, UserRead, current_active_user

router = APIRouter()


@router.get("/me", response_model=UserRead)
async def get_me(user: User = Depends(current_active_user)) -> User:
    return user
