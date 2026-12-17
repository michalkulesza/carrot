import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem, ShoppingListReorderRequest
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()


# NOTE: /order must be defined before /{item_id}
@router.patch("/order", status_code=200)
async def reorder_items(
    body: ShoppingListReorderRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    ordered_ids = [
        item_id
        for category_ids in body.category_orders.values()
        for item_id in category_ids
    ]
    if len(ordered_ids) != len(set(ordered_ids)):
        raise HTTPException(status_code=422, detail="Each item must appear at most once")

    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(False))
    )
    items_by_id = {item.id: item for item in result.scalars().all()}
    # Partial boards are fine (clients send only the aisles they changed; full boards still work),
    # but every listed id must be an active item of this list.
    if not set(ordered_ids) <= set(items_by_id):
        raise HTTPException(
            status_code=422,
            detail="Category orders must only contain active shopping list items",
        )

    for category, item_ids in body.category_orders.items():
        for position, item_id in enumerate(item_ids):
            item = items_by_id[item_id]
            item.category = category
            item.position = position

    await session.commit()

    scope = shopping_list_scope(user.id, household_id)
    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})

    return {}
