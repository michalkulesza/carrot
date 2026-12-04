import asyncio
import re
import uuid
from datetime import date as DateType, datetime

from fastapi import HTTPException
from sqlalchemy import and_, exists, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.config import settings
from api.models import HouseholdMember, Recipe, recipe_households_table, user_recipe_favourites_table
from api.routes.context import get_scope_key
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.allergen_rechecks import active_allergens_for
from api.taxonomy import RecipeTaxonomy, normalize_taxonomy
from api.users import User
from api.services.recipe_queries import _get_household_ids_map, _recipe_filter


def _recipe_write_filter(household_id: uuid.UUID, recipe_id: uuid.UUID):
    return and_(Recipe.id == recipe_id, _recipe_filter(household_id))


def _raise_if_locked_by_other(recipe_id: uuid.UUID, user: User, client_id: str | None) -> None:
    holder = recipe_edit_locks.holder_other_than(recipe_id, user.id, client_id)
    if holder is not None:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "recipe_locked",
                "editor": holder.nickname,
                "same_user": holder.user_id == user.id,
            },
        )


def _apply_taxonomy(recipe: Recipe, taxonomy: RecipeTaxonomy | None) -> None:
    if taxonomy is None:
        return
    recipe.set_taxonomy(normalize_taxonomy(taxonomy))
    recipe.taxonomy_user_edited = True


async def _get_favourite_ids(session: AsyncSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    result = await session.execute(
        select(user_recipe_favourites_table.c.recipe_id)
        .where(user_recipe_favourites_table.c.user_id == user_id)
    )
    return {row[0] for row in result}


async def _viewer_allergens(session: AsyncSession, user: User, household_id: uuid.UUID | None = None) -> frozenset[str]:
    return await active_allergens_for(session, user.id, household_id or user.active_household_id)


_ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")


def _parse_cook_counts_today(value: str, server_today: DateType) -> DateType:
    if _ISO_DATE_PATTERN.fullmatch(value) is None:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    try:
        parsed = DateType.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")

    if abs((parsed - server_today).days) > 1:
        raise HTTPException(status_code=400, detail="today is too far from the server date")

    return parsed


async def _user_household_ids(session: AsyncSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    result = await session.execute(
        select(HouseholdMember.household_id).where(HouseholdMember.user_id == user_id)
    )
    return {row[0] for row in result}


def _require_member_of(member_household_ids: set[uuid.UUID], *household_ids: uuid.UUID) -> None:
    if any(household_id not in member_household_ids for household_id in household_ids):
        raise HTTPException(status_code=403, detail="Not a member of this household")


async def _require_accessible_recipes(
    session: AsyncSession, recipe_ids: list[uuid.UUID], user_id: uuid.UUID, member_household_ids: set[uuid.UUID]
) -> None:
    in_member_household = exists(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.recipe_id == Recipe.id,
            recipe_households_table.c.household_id.in_(member_household_ids),
        )
    )
    result = await session.execute(
        select(Recipe.id).where(Recipe.id.in_(recipe_ids), or_(Recipe.author_id == user_id, in_member_household))
    )
    if {row[0] for row in result} != set(recipe_ids):
        raise HTTPException(status_code=404, detail="Recipe not found")


async def _link_recipes_to_household(session: AsyncSession, recipe_ids: list[uuid.UUID], household_id: uuid.UUID) -> None:
    added_at = datetime.utcnow()
    rows = [{"recipe_id": recipe_id, "household_id": household_id, "added_at": added_at} for recipe_id in recipe_ids]
    await session.execute(
        pg_insert(recipe_households_table).values(rows).on_conflict_do_nothing(index_elements=["recipe_id", "household_id"])
    )


async def _publish_recipes_changed(
    user_id: uuid.UUID, household_ids: set[uuid.UUID], recipe_ids: list[uuid.UUID]
) -> None:
    for household_id in household_ids:
        scope = get_scope_key("recipes", user_id, household_id)
        for recipe_id in recipe_ids:
            await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})


def _schedule_thumbnail_deletion(thumbnail_url: str | None) -> None:
    if thumbnail_url and settings.r2_configured:
        from api.services import r2
        asyncio.create_task(asyncio.to_thread(r2.delete_image, thumbnail_url))


async def _affected_household_ids(
    session: AsyncSession, recipe_ids: list[uuid.UUID], *household_ids: uuid.UUID
) -> set[uuid.UUID]:
    household_ids_map = await _get_household_ids_map(session, recipe_ids)
    linked = {household_id for ids in household_ids_map.values() for household_id in ids}
    return linked | set(household_ids)
