import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut, MealPlanSetRequest
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _publish_change, _parse_date, _entries_on, _require_accessible_recipes


router = APIRouter()


@router.put("/{date_str}", response_model=MealPlanEntryOut)
async def set_meal_plan_entry(
    date_str: str,
    body: MealPlanSetRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> MealPlanEntryOut:
    date = _parse_date(date_str)
    recipes = await _require_accessible_recipes(
        session, household_id, {body.recipe_id} if body.recipe_id is not None else set()
    )
    recipe = recipes.get(body.recipe_id) if body.recipe_id is not None else None

    existing = await _entries_on(session, household_id, date)
    if not existing:
        entry = MealPlanEntry(
            user_id=user.id,
            household_id=household_id,
            date=date,
            recipe_id=body.recipe_id,
            recipe=recipe,
            text=body.text,
        )
        session.add(entry)
    else:
        entry = existing[0]
        entry.recipe_id = body.recipe_id
        entry.recipe = recipe
        entry.text = body.text
        for extra in existing[1:]:
            await session.delete(extra)

    await session.commit()
    await session.refresh(entry)

    await _publish_change(user, household_id, date_str)

    return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry)]))[0]
