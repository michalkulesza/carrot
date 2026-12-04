import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import DishTypeTileUpdate, Recipe, UserPreferences, UserPreferencesOut
from api.routes.context import get_active_household_id
from api.routes.preferences.common import _new_preferences
from api.services.recipe_queries import _recipe_filter
from api.taxonomy import DISH_TYPES
from api.users import User, current_active_user

router = APIRouter()


@router.put("/dish-type-tiles/{dish_type}", response_model=UserPreferencesOut)
async def update_dish_type_tile(
    dish_type: str,
    body: DishTypeTileUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> UserPreferencesOut:
    if dish_type not in DISH_TYPES:
        raise HTTPException(status_code=422, detail="Unknown dish type")

    recipe_id: str | None = None
    if body.recipe_id is not None:
        try:
            parsed_recipe_id = uuid.UUID(body.recipe_id)
        except ValueError:
            raise HTTPException(status_code=404, detail="Recipe unavailable")

        recipe = await session.scalar(
            select(Recipe.id).where(
                Recipe.id == parsed_recipe_id,
                or_(Recipe.author_id == user.id, _recipe_filter(household_id)),
            )
        )
        if recipe is None:
            raise HTTPException(status_code=404, detail="Recipe unavailable")
        recipe_id = str(parsed_recipe_id)

    result = await session.execute(
        select(UserPreferences).where(UserPreferences.user_id == user.id)
    )
    prefs = result.scalar_one_or_none()
    if prefs is None:
        prefs = _new_preferences(user.id)
        session.add(prefs)

    overrides = {key: value for key, value in (prefs.dish_type_tile_overrides or {}).items() if key != dish_type}
    if recipe_id is not None:
        overrides[dish_type] = recipe_id
    prefs.dish_type_tile_overrides = overrides
    await session.commit()
    await session.refresh(prefs)
    return UserPreferencesOut.model_validate(prefs)
