import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem, ShoppingListItemOut, ShoppingListItemsCreate, ShoppingCategory
from api.routes.context import get_active_household_id
from api.services.shopping_item_events import record_shopping_events
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()


@router.post("", response_model=list[ShoppingListItemOut], status_code=201)
async def add_items(
    body: ShoppingListItemsCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[ShoppingListItemOut]:
    requested_ids = [item.id for item in body.items]
    existing_result = await session.execute(
        select(ShoppingListItem).where(ShoppingListItem.id.in_(requested_ids))
    )
    existing_by_id = {item.id: item for item in existing_result.scalars().all()}

    # An id that belongs to another household must not be revealed: treat it as unused and insert
    # the item under a fresh server id (the client reconciles by the ids in the response).
    reassigned_ids: dict[uuid.UUID, uuid.UUID] = {}
    for input_item in body.items:
        existing_item = existing_by_id.get(input_item.id)
        if existing_item is None:
            continue
        if existing_item.household_id != household_id:
            del existing_by_id[input_item.id]
            reassigned_ids[input_item.id] = uuid.uuid4()
            continue

        text = input_item.text.strip()
        if (
            existing_item.user_id != user.id
            or existing_item.text != text
            or existing_item.category != input_item.category
        ):
            raise HTTPException(status_code=409, detail="Shopping item ID conflicts with an existing item")

    active_positions_result = await session.execute(
        select(ShoppingListItem.category, ShoppingListItem.position)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(False))
    )
    max_positions: dict[ShoppingCategory, int] = {}
    for category, position in active_positions_result.all():
        max_positions[category] = max(max_positions.get(category, -1), position)

    next_positions = {category: position + 1 for category, position in max_positions.items()}
    new_items = []
    returned_items = []
    for input_item in body.items:
        text = input_item.text.strip()
        if not text:
            continue

        existing_item = existing_by_id.get(input_item.id)
        if existing_item is not None:
            returned_items.append(existing_item)
            continue

        position = next_positions.get(input_item.category, 0)
        next_positions[input_item.category] = position + 1
        item = ShoppingListItem(
            id=reassigned_ids.get(input_item.id, input_item.id),
            user_id=user.id,
            household_id=household_id,
            text=text,
            category=input_item.category,
            completed=False,
            position=position,
        )
        session.add(item)
        new_items.append(item)
        returned_items.append(item)

    await record_shopping_events(
        session, household_id=household_id, user_id=user.id, items=new_items, kind="added"
    )
    await session.commit()
    for item in new_items:
        await session.refresh(item)

    scope = shopping_list_scope(user.id, household_id)
    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})

    return [ShoppingListItemOut.model_validate(i) for i in returned_items]
