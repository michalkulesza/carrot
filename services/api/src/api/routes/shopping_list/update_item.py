import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem, ShoppingListItemOut, ShoppingListItemUpdate
from api.routes.context import get_active_household_id
from api.shopping_list_order import tick_item, untick_item
from api.services.shopping_item_events import record_shopping_events
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()


@router.patch("/{item_id}", response_model=ShoppingListItemOut)
async def update_item(
    item_id: uuid.UUID,
    body: ShoppingListItemUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> ShoppingListItemOut:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.id == item_id)
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Item not found")

    scope = shopping_list_scope(user.id, household_id)

    # 409 backstop: reject text edits and completion toggles while another user holds the edit lock
    if (body.text is not None or body.completed is not None) and broadcaster.is_locked_by_other(
        scope, item_id, user.id
    ):
        raise HTTPException(status_code=409, detail="Item is being edited by another user")

    if body.completed is not None:
        # Lock first, then compare: duplicate concurrent toggles must see each other's committed state.
        category_result = await session.execute(
            select(ShoppingListItem)
            .where(_scope_filter(user.id, household_id))
            .where(ShoppingListItem.category == item.category)
            .order_by(ShoppingListItem.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        category_items = list(category_result.scalars().all())
        if not any(row is item for row in category_items):
            raise HTTPException(status_code=409, detail="Item changed, please retry")
        if body.completed != item.completed:
            if body.completed:
                tick_item(item, category_items)
                await record_shopping_events(
                    session, household_id=household_id, user_id=user.id, items=[item], kind="bought"
                )
            else:
                untick_item(item, category_items)

    if body.text is not None:
        item.text = body.text.strip()

    item.updated_at = datetime.utcnow()
    await session.commit()
    await session.refresh(item)

    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})

    return ShoppingListItemOut.model_validate(item)
