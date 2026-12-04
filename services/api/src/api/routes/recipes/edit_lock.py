import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe
from api.routes.context import get_active_household_id
from api.services.recipe_edit_locks import recipe_edit_locks
from api.users import User, current_active_user, presence_nickname
from api.routes.recipes.common import _raise_if_locked_by_other, _recipe_write_filter

router = APIRouter()


class EditLockBody(BaseModel):
    action: Literal["start", "keepalive", "stop"]


@router.post("/{recipe_id}/edit-lock", status_code=204)
async def update_edit_lock(
    recipe_id: uuid.UUID,
    body: EditLockBody,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(Recipe.id).where(_recipe_write_filter(household_id, recipe_id))
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    if body.action == "stop":
        recipe_edit_locks.release(recipe_id, user.id, client_id)
        return

    _raise_if_locked_by_other(recipe_id, user, client_id)
    recipe_edit_locks.acquire(recipe_id, user.id, client_id, presence_nickname(user))
