from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipesDeleteRequest
from api.users import User, current_active_user
from api.services.recipe_queries import _get_household_ids_map
from api.routes.recipes.common import _publish_recipes_changed, _schedule_thumbnail_deletion

router = APIRouter()


@router.post("/delete", status_code=204)
async def delete_recipes(
    body: RecipesDeleteRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    result = await session.execute(select(Recipe).where(Recipe.id.in_(recipe_ids)))
    recipes_to_delete = list(result.scalars().all())
    if not recipes_to_delete:
        return
    if any(recipe.author_id != user.id for recipe in recipes_to_delete):
        raise HTTPException(status_code=403, detail="Only the author can delete this recipe everywhere")

    household_ids_map = await _get_household_ids_map(session, [recipe.id for recipe in recipes_to_delete])
    deleted = [
        (recipe.id, household_ids_map.get(recipe.id, []), recipe.thumbnail_url)
        for recipe in recipes_to_delete
    ]
    for recipe in recipes_to_delete:
        await session.delete(recipe)
    await session.commit()

    for recipe_id, household_ids, thumbnail_url in deleted:
        await _publish_recipes_changed(user.id, set(household_ids), [recipe_id])
        _schedule_thumbnail_deletion(thumbnail_url)
