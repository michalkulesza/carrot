import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipeOut, recipe_related_recipes_table
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services import ai_consent
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _recipe_filter
from api.routes.recipes.common import _get_favourite_ids, _viewer_allergens

router = APIRouter()


@router.get("/{recipe_id}/related", response_model=list[RecipeOut])
async def list_related_recipes(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    related_ids = select(recipe_related_recipes_table.c.related_recipe_id).where(
        recipe_related_recipes_table.c.recipe_id == recipe_id
    ).union(select(recipe_related_recipes_table.c.recipe_id).where(
        recipe_related_recipes_table.c.related_recipe_id == recipe_id
    ))
    recipes = list((await session.scalars(
        select(Recipe).where(_recipe_filter(household_id), Recipe.id.in_(related_ids))
    )).all())
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipes(session, [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in recipes])
