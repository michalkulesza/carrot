import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import NamedTuple

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import BuyAgainSuggestionOut, ShoppingCategory, ShoppingItemEvent, ShoppingListItem
from api.routes.context import get_active_household_id
from api.services.shopping_list import _scope_filter
from api.shopping_item_names import name_key
from api.users import User, current_active_user


router = APIRouter(prefix="/shopping-list", tags=["shopping-list"])

WINDOW_DAYS = 180
MIN_EVENTS = 2
BOUGHT_WEIGHT = 2


class EventRow(NamedTuple):
    name_key: str
    display_name: str
    category: str
    kind: str
    created_at: datetime


def rank_suggestions(
    events: list[EventRow], excluded_keys: set[str], limit: int
) -> list[BuyAgainSuggestionOut]:
    """score = bought * 2 + added; needs >= 2 events; ties go to the most recent event."""
    by_key: dict[str, list[EventRow]] = defaultdict(list)
    for event in events:
        by_key[event.name_key].append(event)

    ranked = []
    for key, rows in by_key.items():
        if key in excluded_keys or len(rows) < MIN_EVENTS:
            continue
        bought = sum(1 for row in rows if row.kind == "bought")
        latest = max(rows, key=lambda row: row.created_at)
        ranked.append((bought * BOUGHT_WEIGHT + (len(rows) - bought), latest.created_at, latest, len(rows)))

    ranked.sort(key=lambda entry: (entry[0], entry[1]), reverse=True)
    return [
        BuyAgainSuggestionOut(name=latest.display_name, category=ShoppingCategory(latest.category), count=count)
        for _, _, latest, count in ranked[:limit]
    ]


@router.get("/buy-again", response_model=list[BuyAgainSuggestionOut])
async def buy_again(
    limit: int = Query(24, ge=1, le=50),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[BuyAgainSuggestionOut]:
    since = datetime.now(timezone.utc) - timedelta(days=WINDOW_DAYS)
    event_result = await session.execute(
        select(
            ShoppingItemEvent.name_key,
            ShoppingItemEvent.display_name,
            ShoppingItemEvent.category,
            ShoppingItemEvent.kind,
            ShoppingItemEvent.created_at,
        )
        .where(ShoppingItemEvent.household_id == household_id)
        .where(ShoppingItemEvent.created_at >= since)
    )
    events = [EventRow(*row) for row in event_result.all()]

    active_result = await session.execute(
        select(ShoppingListItem.text)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(False))
    )
    excluded = {name_key(text) for text in active_result.scalars().all()}

    return rank_suggestions(events, excluded, limit)
