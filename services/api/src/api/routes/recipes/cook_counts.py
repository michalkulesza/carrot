import uuid
from datetime import date as DateType, datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.routes.recipes.common import _parse_cook_counts_today

router = APIRouter()


def _cook_counts_statement(household_id: uuid.UUID, today: DateType):
    return (
        select(MealPlanEntry.recipe_id, func.count(MealPlanEntry.date.distinct()))
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.date < today,
            MealPlanEntry.recipe_id.is_not(None),
        )
        .group_by(MealPlanEntry.recipe_id)
    )


@router.get("/cook-counts")
async def recipe_cook_counts(
    today: str = Query(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int]:
    parsed_today = _parse_cook_counts_today(today, datetime.now(timezone.utc).date())
    result = await session.execute(_cook_counts_statement(household_id, parsed_today))

    return {str(recipe_id): count for recipe_id, count in result.all() if count > 0}
