import uuid
from datetime import datetime

from sqlalchemy import exists, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import ImportJob, ImportJobStatus, Recipe, RecipeOut, recipe_households_table
from api.services.allergen_keys import viewer_components


def _recipe_filter(household_id: uuid.UUID):
    return exists(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.household_id == household_id,
            recipe_households_table.c.recipe_id == Recipe.id,
        )
    )


def _not_awaiting_children():
    return ~exists(
        select(ImportJob.id).where(
            ImportJob.result_recipe_id == Recipe.id,
            ImportJob.status == ImportJobStatus.AWAITING_CHILDREN,
        )
    )


async def _get_household_ids_map(session: AsyncSession, recipe_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[uuid.UUID]]:
    if not recipe_ids:
        return {}
    result = await session.execute(
        select(recipe_households_table.c.recipe_id, recipe_households_table.c.household_id)
        .where(recipe_households_table.c.recipe_id.in_(recipe_ids))
    )
    household_ids_map: dict[uuid.UUID, list[uuid.UUID]] = {}
    for recipe_id, household_id in result.all():
        household_ids_map.setdefault(recipe_id, []).append(household_id)
    return household_ids_map


async def _link_recipe_to_household(session: AsyncSession, recipe_id: uuid.UUID, household_id: uuid.UUID) -> None:
    await session.execute(
        pg_insert(recipe_households_table)
        .values(recipe_id=recipe_id, household_id=household_id, added_at=datetime.utcnow())
        .on_conflict_do_nothing(index_elements=["recipe_id", "household_id"])
    )


def _build_recipe_out(
    recipe: Recipe,
    favourite_ids: set[uuid.UUID] | None = None,
    household_ids: list[uuid.UUID] | None = None,
    viewer_allergens: frozenset[str] | None = None,
) -> RecipeOut:
    out = RecipeOut.model_validate(recipe)
    if viewer_allergens is not None:
        out.components = viewer_components(out.components, viewer_allergens)
    if recipe.author is not None:
        out.added_by = recipe.author.nickname or recipe.author.email
    if favourite_ids is not None:
        out.is_favourite = recipe.id in favourite_ids
    out.household_ids = household_ids or []
    return out
