import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanAddRequest, MealPlanEntry, MealPlanEntryOut
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import (
    _publish_change,
    _parse_date,
    _entries_on,
    _entry_key,
    _dish_key,
    _require_accessible_recipes,
)


router = APIRouter()


@router.post("/{date_str}/entries", response_model=list[MealPlanEntryOut])
async def add_meal_plan_entries(
    date_str: str,
    body: MealPlanAddRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[MealPlanEntryOut]:
    date = _parse_date(date_str)
    recipe_ids = {item.recipe_id for item in body.items if item.recipe_id is not None}
    recipes = await _require_accessible_recipes(session, household_id, recipe_ids)

    existing = await _entries_on(session, household_id, date)
    seen = {_entry_key(entry) for entry in existing}

    base = datetime.now(timezone.utc)
    added = 0
    for item in body.items:
        key = _dish_key(item.recipe_id, item.text)
        if key in seen:
            continue
        seen.add(key)
        session.add(
            MealPlanEntry(
                user_id=user.id,
                household_id=household_id,
                date=date,
                recipe_id=item.recipe_id,
                recipe=recipes.get(item.recipe_id) if item.recipe_id is not None else None,
                text=item.text,
                created_at=base + timedelta(microseconds=added),
            )
        )
        added += 1

    if added:
        await session.commit()
        await _publish_change(user, household_id, date_str)

    entries = await _entries_on(session, household_id, date)
    return await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry) for entry in entries])
