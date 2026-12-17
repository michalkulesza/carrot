import uuid
from collections import defaultdict
from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem
from api.routes.context import get_active_household_id
from api.shopping_list_order import tick_item, untick_item
from api.services.shopping_item_events import record_shopping_events
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()

MAX_BULK_IDS = 200


class ShoppingListToggleMany(BaseModel):
    ids: list[uuid.UUID] = Field(max_length=MAX_BULK_IDS)
    completed: bool


class ShoppingListToggleManyResult(BaseModel):
    updated_ids: list[uuid.UUID]


# NOTE: /bulk-complete must be defined before /{item_id}
@router.patch("/bulk-complete", response_model=ShoppingListToggleManyResult)
async def toggle_items(
    body: ShoppingListToggleMany,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> ShoppingListToggleManyResult:
    """Idempotent bulk tick/untick to an absolute state; items another user is editing are skipped."""
    requested = set(body.ids)
    scope = shopping_list_scope(user.id, household_id)

    target_result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.id.in_(requested))
    )
    categories = {item.category for item in target_result.scalars().all()}
    if not categories:
        return ShoppingListToggleManyResult(updated_ids=[])

    # Lock the affected aisles (in a stable order) so concurrent toggles see each other's state.
    category_result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.category.in_(categories))
        .order_by(ShoppingListItem.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    by_category: dict = defaultdict(list)
    for row in category_result.scalars().all():
        by_category[row.category].append(row)

    updated: list[uuid.UUID] = []
    newly_bought: list[ShoppingListItem] = []
    for category_items in by_category.values():
        for item in [row for row in category_items if row.id in requested]:
            if broadcaster.is_locked_by_other(scope, item.id, user.id):
                continue
            updated.append(item.id)
            if item.completed == body.completed:
                continue
            if body.completed:
                tick_item(item, category_items)
                newly_bought.append(item)
            else:
                untick_item(item, category_items)
            item.updated_at = datetime.utcnow()

    await record_shopping_events(
        session, household_id=household_id, user_id=user.id, items=newly_bought, kind="bought"
    )
    await session.commit()

    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})

    return ShoppingListToggleManyResult(updated_ids=updated)
