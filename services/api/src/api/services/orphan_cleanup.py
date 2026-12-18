import uuid
from typing import Iterable

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Recipe, recipe_households_table


async def delete_orphan_recipes(session: AsyncSession, recipe_ids: Iterable[uuid.UUID]) -> set[str]:
    """Delete the given recipes that have no author and no household; return their thumbnail URLs.

    The caller owns the commit. Pass the URLs to delete_unreferenced_thumbnails only after it succeeds:
    a deleted photo cannot be rolled back.
    """
    ids = list(recipe_ids)
    if not ids:
        return set()
    has_household_link = exists(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.recipe_id == Recipe.id
        )
    )
    result = await session.execute(
        select(Recipe).where(
            Recipe.id.in_(ids),
            Recipe.author_id.is_(None),
            ~has_household_link,
        )
    )
    orphans = result.scalars().all()
    thumbnail_urls = {recipe.thumbnail_url for recipe in orphans if recipe.thumbnail_url}
    for recipe in orphans:
        await session.delete(recipe)
    return thumbnail_urls
