import re
import uuid
from datetime import date as DateType

from fastapi import HTTPException
from sqlalchemy import and_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.models import MealPlanEntry, Recipe
from api.routes.context import get_scope_key
from api.services.recipe_queries import _recipe_filter
from api.users import User


_ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")


def _parse_date(value: str) -> DateType:
    if _ISO_DATE_PATTERN.fullmatch(value) is None:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    try:
        return DateType.fromisoformat(value)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid date format, use YYYY-MM-DD",
        ) from None


def _entry_filter(household_id: uuid.UUID, date: DateType):
    return and_(MealPlanEntry.household_id == household_id, MealPlanEntry.date == date)


def _entry_order():
    return (MealPlanEntry.date, MealPlanEntry.created_at, MealPlanEntry.id)


def _dish_key(recipe_id: uuid.UUID | None, text: str | None) -> tuple[str, object]:
    if recipe_id is not None:
        return ("recipe", recipe_id)
    return ("text", (text or "").strip().lower())


def _entry_key(entry: MealPlanEntry) -> tuple[str, object]:
    return _dish_key(entry.recipe_id, entry.text)


async def _entries_on(
    session: AsyncSession, household_id: uuid.UUID, date: DateType
) -> list[MealPlanEntry]:
    result = await session.execute(
        select(MealPlanEntry)
        .where(_entry_filter(household_id, date))
        .order_by(*_entry_order())
    )
    return list(result.scalars().all())


async def _require_accessible_recipes(
    session: AsyncSession, household_id: uuid.UUID, recipe_ids: set[uuid.UUID]
) -> dict[uuid.UUID, Recipe]:
    if not recipe_ids:
        return {}
    result = await session.execute(
        select(Recipe).where(Recipe.id.in_(recipe_ids), _recipe_filter(household_id))
    )
    recipes = {recipe.id: recipe for recipe in result.scalars().all()}
    if len(recipes) != len(recipe_ids):
        raise HTTPException(status_code=404, detail="Recipe not found")
    return recipes


async def _move_entries(
    session: AsyncSession,
    household_id: uuid.UUID,
    sources: list[MealPlanEntry],
    to_date: DateType,
) -> list[MealPlanEntry]:
    target_by_key = {_entry_key(entry): entry for entry in await _entries_on(session, household_id, to_date)}

    resulting: list[MealPlanEntry] = []
    for source in sources:
        key = _entry_key(source)
        existing = target_by_key.get(key)
        if existing is not None:
            await session.delete(source)
            resulting.append(existing)
            continue
        source.date = to_date
        target_by_key[key] = source
        resulting.append(source)

    return resulting


async def _publish_change(
    user: User, household_id: uuid.UUID, date_str: str, to: str | None = None
) -> None:
    scope = get_scope_key("meal-plan", user.id, household_id)
    event: dict[str, str] = {"type": "meal_plan_changed", "date": date_str}
    if to is not None:
        event["to"] = to
    await broadcaster.publish(scope, event)
