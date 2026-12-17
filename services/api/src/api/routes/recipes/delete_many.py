from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipesDeleteRequest
from api.users import User, current_active_user
from api.services.recipe_queries import _get_household_ids_map
from api.routes.recipes.common import _publish_recipes_changed, _raise_if_locked_by_other, _visible_to_user
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnail

router = APIRouter()


@router.post("/delete", status_code=204)
async def delete_recipes(
    body: RecipesDeleteRequest,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    result = await session.execute(select(Recipe).where(Recipe.id.in_(recipe_ids), _visible_to_user(user.id)))
    recipes_to_delete = list(result.scalars().all())
    if not recipes_to_delete:
        return
    if any(recipe.author_id != user.id for recipe in recipes_to_delete):
        raise HTTPException(status_code=403, detail="Only the author can delete this recipe everywhere")
    for recipe in recipes_to_delete:
        _raise_if_locked_by_other(recipe.id, user, client_id)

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

    # Recipes in one batch can share a thumbnail; check each URL once, after every row is gone.
    for thumbnail_url in dict.fromkeys(url for _, _, url in deleted if url):
        await delete_unreferenced_thumbnail(session, thumbnail_url)
