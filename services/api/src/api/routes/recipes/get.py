import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipeOut
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services import ai_consent
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _recipe_filter
from api.routes.recipes.common import _get_favourite_ids, _viewer_allergens

router = APIRouter()


@router.get("/{recipe_id}", response_model=RecipeOut)
async def get_recipe(
    recipe_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    try:
        parsed_recipe_id = uuid.UUID(recipe_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Recipe unavailable")

    recipe = await session.scalar(
        select(Recipe).where(
            Recipe.id == parsed_recipe_id,
            or_(Recipe.author_id == user.id, _recipe_filter(household_id)),
        )
    )
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe unavailable")

    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens))
