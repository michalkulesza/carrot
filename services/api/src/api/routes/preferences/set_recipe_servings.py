from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import RecipeServingPreferenceUpdate, UserPreferences, UserPreferencesOut
from api.routes.preferences.common import _new_preferences
from api.users import User, current_active_user

router = APIRouter()


@router.put("/recipe-servings/{recipe_id}", response_model=UserPreferencesOut)
async def update_recipe_serving_preference(
    recipe_id: str,
    body: RecipeServingPreferenceUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> UserPreferencesOut:
    result = await session.execute(
        select(UserPreferences).where(UserPreferences.user_id == user.id)
    )
    prefs = result.scalar_one_or_none()
    if prefs is None:
        prefs = _new_preferences(user.id)
        session.add(prefs)

    # A brand-new row hasn't been flushed yet, so its column default ({}) isn't applied.
    existing_overrides = prefs.recipe_serving_overrides or {}
    prefs.recipe_serving_overrides = {
        **existing_overrides,
        recipe_id: body.servings,
    }
    await session.commit()
    await session.refresh(prefs)
    return UserPreferencesOut.model_validate(prefs)
