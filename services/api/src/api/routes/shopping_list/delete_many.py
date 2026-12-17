import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()

MAX_BULK_IDS = 200


class ShoppingListDeleteMany(BaseModel):
    ids: list[uuid.UUID] = Field(max_length=MAX_BULK_IDS)


class ShoppingListDeleteManyResult(BaseModel):
    deleted_ids: list[uuid.UUID]


# NOTE: /delete must be defined before any /{item_id} route.
@router.post("/delete", response_model=ShoppingListDeleteManyResult)
async def delete_items(
    body: ShoppingListDeleteMany,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> ShoppingListDeleteManyResult:
    """Idempotent bulk delete: unknown ids count as deleted, items another user is editing are kept."""
    requested = set(body.ids)
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.id.in_(requested))
    )
    scope = shopping_list_scope(user.id, household_id)

    kept: set[uuid.UUID] = set()
    for item in result.scalars().all():
        if broadcaster.is_locked_by_other(scope, item.id, user.id):
            kept.add(item.id)
            continue
        await session.delete(item)
    await session.commit()

    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})

    deleted = [item_id for item_id in dict.fromkeys(body.ids) if item_id not in kept]
    return ShoppingListDeleteManyResult(deleted_ids=deleted)
