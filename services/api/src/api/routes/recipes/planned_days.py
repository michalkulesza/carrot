import uuid
from datetime import date as DateType, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MAX_BULK_RECIPE_IDS
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.routes.recipes.common import _parse_cook_counts_today

router = APIRouter()


def _parse_recipe_ids(value: str) -> list[uuid.UUID]:
    try:
        recipe_ids = list(dict.fromkeys(uuid.UUID(part.strip()) for part in value.split(",") if part.strip()))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid recipe id")

    if len(recipe_ids) > MAX_BULK_RECIPE_IDS:
        raise HTTPException(status_code=400, detail="Too many recipe ids")

    return recipe_ids


def _planned_days_statement(household_id: uuid.UUID, recipe_ids: list[uuid.UUID], from_date: DateType):
    return (
        select(MealPlanEntry.recipe_id, func.count(MealPlanEntry.date.distinct()))
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.recipe_id.in_(recipe_ids),
            MealPlanEntry.date >= from_date,
        )
        .group_by(MealPlanEntry.recipe_id)
    )


@router.get("/planned-days")
async def recipe_planned_days(
    ids: str = Query(...),
    from_: str = Query(..., alias="from"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int]:
    recipe_ids = _parse_recipe_ids(ids)
    from_date = _parse_cook_counts_today(from_, datetime.now(timezone.utc).date())
    if not recipe_ids:
        return {}

    result = await session.execute(_planned_days_statement(household_id, recipe_ids, from_date))

    return {str(recipe_id): count for recipe_id, count in result.all() if count > 0}
