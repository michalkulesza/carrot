import uuid

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, recipe_households_table
from api.routes.context import get_scope_key
from api.users import User, current_active_user
from api.routes.recipes.common import _raise_if_locked_by_other, _visible_to_user
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnail

router = APIRouter()


@router.delete("/{recipe_id}", status_code=204)
async def delete_recipe(
    recipe_id: uuid.UUID,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    # Recipes the caller cannot see look the same as missing ones (no existence oracle).
    recipe = await session.scalar(select(Recipe).where(Recipe.id == recipe_id, _visible_to_user(user.id)))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if recipe.author_id != user.id:
        raise HTTPException(status_code=403, detail="Only the author can delete this recipe everywhere")
    _raise_if_locked_by_other(recipe_id, user, client_id)

    household_ids_result = await session.execute(
        select(recipe_households_table.c.household_id).where(recipe_households_table.c.recipe_id == recipe_id)
    )
    affected_household_ids = [row[0] for row in household_ids_result]

    thumbnail_url = recipe.thumbnail_url
    await session.delete(recipe)
    await session.commit()

    for household_id in affected_household_ids:
        scope = get_scope_key("recipes", user.id, household_id)
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})

    await delete_unreferenced_thumbnail(session, thumbnail_url)
