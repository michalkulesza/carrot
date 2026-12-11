import asyncio
import json
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import (
    ShoppingListItem,
    ShoppingListItemOut,
    ShoppingListItemUpdate,
    ShoppingListItemsCreate,
    ShoppingListReorderRequest,
    ShoppingCategory,
)
from api.routes.context import get_active_household_id, get_scope_key
from api.services.shopping_item_events import record_shopping_events
from api.shopping_list_order import tick_item, untick_item
from api.users import presence_nickname, User, current_active_user

router = APIRouter(prefix="/shopping-list", tags=["shopping-list"])


def _scope_filter(user_id: uuid.UUID, household_id: uuid.UUID):
    return ShoppingListItem.household_id == household_id


def shopping_list_scope(user_id: uuid.UUID, household_id: uuid.UUID) -> str:
    return get_scope_key("shopping-list", user_id, household_id)


async def shopping_list_snapshot(
    session: AsyncSession, user_id: uuid.UUID, household_id: uuid.UUID
) -> list[dict]:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user_id, household_id))
        .order_by(
            ShoppingListItem.completed.asc(),
            ShoppingListItem.category.asc(),
            ShoppingListItem.position.asc(),
            ShoppingListItem.created_at.asc(),
            ShoppingListItem.id.asc(),
        )
    )
    return [
        ShoppingListItemOut.model_validate(i).model_dump(mode="json")
        for i in result.scalars().all()
    ]


class PresenceBody(BaseModel):
    action: Literal["start", "stop", "keepalive"]
    item_id: uuid.UUID | None = None


@router.get("", response_model=list[ShoppingListItemOut])
async def list_items(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[ShoppingListItemOut]:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .order_by(
            ShoppingListItem.completed.asc(),
            ShoppingListItem.category.asc(),
            ShoppingListItem.position.asc(),
            ShoppingListItem.created_at.asc(),
            ShoppingListItem.id.asc(),
        )
    )
    return [ShoppingListItemOut.model_validate(i) for i in result.scalars().all()]


# NOTE: /stream must be defined before /{item_id}
@router.get("/stream")
async def stream_shopping_list(
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    scope = shopping_list_scope(user.id, household_id)
    initial_items = await shopping_list_snapshot(session, user.id, household_id)
    initial_presence = broadcaster.get_presence(scope)
    # This is a long-lived SSE connection — release the DB connection back to
    # the pool now instead of holding it for the stream's entire lifetime
    # (otherwise a handful of open shopping-list screens exhausts the pool).
    await session.close()

    async def event_gen():
        yield f"data: {json.dumps({'type': 'list_snapshot', 'items': initial_items})}\n\n"
        yield f"data: {json.dumps({'type': 'presence', 'users': initial_presence})}\n\n"
        q = await broadcaster.subscribe(scope)
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"data: {json.dumps(event)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
        finally:
            broadcaster.unsubscribe(scope, q)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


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

    for input_item in body.items:
        existing_item = existing_by_id.get(input_item.id)
        if existing_item is None:
            continue

        text = input_item.text.strip()
        if (
            existing_item.household_id != household_id
            or existing_item.user_id != user.id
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
            id=input_item.id,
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


# NOTE: /presence must be defined before /{item_id}
@router.post("/presence", status_code=204)
async def update_presence(
    body: PresenceBody,
    user: User = Depends(current_active_user),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    scope = shopping_list_scope(user.id, household_id)
    nickname = presence_nickname(user)

    if body.action == "stop":
        broadcaster.clear_presence(scope, user.id)
    else:
        broadcaster.set_presence(scope, user.id, nickname, body.item_id)

    presence = broadcaster.get_presence(scope)
    await broadcaster.publish(scope, {"type": "presence", "users": presence})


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
        raise HTTPException(status_code=422, detail="Each active item must appear exactly once")

    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(False))
    )
    items_by_id = {item.id: item for item in result.scalars().all()}
    if set(ordered_ids) != set(items_by_id):
        raise HTTPException(
            status_code=422,
            detail="Category orders must contain every active shopping list item exactly once",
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


# NOTE: /completed must be defined before /{item_id}
@router.delete("/completed", status_code=204)
async def clear_completed(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(True))
    )
    for item in result.scalars().all():
        await session.delete(item)
    await session.commit()

    scope = shopping_list_scope(user.id, household_id)
    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})


@router.delete("/{item_id}", status_code=204)
async def delete_item(
    item_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.id == item_id)
    )
    item = result.scalar_one_or_none()
    if item is None:
        raise HTTPException(status_code=404, detail="Item not found")

    scope = shopping_list_scope(user.id, household_id)

    # 409 backstop: reject delete while another user is actively editing
    if broadcaster.is_locked_by_other(scope, item_id, user.id):
        raise HTTPException(status_code=409, detail="Item is being edited by another user")

    await session.delete(item)
    await session.commit()

    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})
