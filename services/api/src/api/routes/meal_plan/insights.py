import uuid
from datetime import date as DateType, datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, Recipe
from api.routes.context import get_active_household_id
from api.routes.dates import parse_client_today
from api.services.meal_plan_insights import (
    Entry,
    InsightRecipe,
    compute_insights,
    window_start,
)
from api.users import User, current_active_user

router = APIRouter()


def _entries_statement(household_id: uuid.UUID, today: DateType):
    return select(MealPlanEntry.date, MealPlanEntry.recipe_id, MealPlanEntry.text).where(
        MealPlanEntry.household_id == household_id,
        MealPlanEntry.date >= window_start("12m", today),
        MealPlanEntry.date <= today,
    )


@router.get("/insights")
async def get_meal_plan_insights(
    today: str = Query(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    parsed_today = parse_client_today(today, datetime.now(timezone.utc).date())

    entry_rows = (await session.execute(_entries_statement(household_id, parsed_today))).all()
    entries = [Entry(date=row[0], recipe_id=row[1], text=row[2]) for row in entry_rows]

    recipe_ids = {entry.recipe_id for entry in entries if entry.recipe_id is not None}
    recipes: dict[uuid.UUID, InsightRecipe] = {}
    if recipe_ids:
        recipe_rows = (
            await session.execute(
                select(Recipe.id, Recipe.title, Recipe.protein, Recipe.carb).where(Recipe.id.in_(recipe_ids))
            )
        ).all()
        recipes = {
            row[0]: InsightRecipe(id=row[0], title=row[1], protein=row[2] or [], carb=row[3] or [])
            for row in recipe_rows
        }

    return compute_insights(entries, recipes, parsed_today)
