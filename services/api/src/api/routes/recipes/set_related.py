import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, RecipeOut, RelatedRecipeRequest, recipe_related_recipes_table
from api.routes.context import get_active_household_id, get_scope_key
from api.services import ai_consent
from api.services.related_recipes import add_related_recipes
from api.users import User, current_active_user
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _recipe_filter
from api.routes.recipes.common import _get_favourite_ids, _recipe_write_filter, _viewer_allergens

router = APIRouter()


@router.put("/{recipe_id}/related", response_model=list[RecipeOut])
async def set_related_recipes(
    recipe_id: uuid.UUID,
    body: RelatedRecipeRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    source = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)))
    if source is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    target_ids = set(body.recipe_ids)
    if recipe_id in target_ids:
        raise HTTPException(status_code=422, detail="recipe_cannot_relate_to_itself")
    targets = list((await session.scalars(select(Recipe).where(_recipe_filter(household_id), Recipe.id.in_(target_ids)))).all())
    if len(targets) != len(target_ids):
        raise HTTPException(status_code=404, detail="Related recipe not found")
    await session.execute(delete(recipe_related_recipes_table).where(
        (recipe_related_recipes_table.c.recipe_id == recipe_id) |
        (recipe_related_recipes_table.c.related_recipe_id == recipe_id)
    ))
    await add_related_recipes(session, recipe_id, [target.id for target in targets])
    await session.commit()
    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [t.id for t in targets])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipes(session, [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in targets])
