from typing import Any

from fastapi import APIRouter, Depends

from api.users import User, current_active_user

router = APIRouter(prefix="/tags", tags=["tags"])


@router.get("")
async def list_tags(user: User = Depends(current_active_user)) -> list[Any]:
    return []
