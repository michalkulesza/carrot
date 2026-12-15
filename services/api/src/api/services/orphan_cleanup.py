import uuid
from typing import Iterable

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Recipe, recipe_households_table
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnail


async def delete_orphan_recipes(session: AsyncSession, recipe_ids: Iterable[uuid.UUID]) -> None:
    ids = list(recipe_ids)
    if not ids:
        return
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
    if thumbnail_urls:
        await session.flush()
    for thumbnail_url in thumbnail_urls:
        await delete_unreferenced_thumbnail(session, thumbnail_url)
