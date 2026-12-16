import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import (
    DishTypeTileUpdate,
    Recipe,
    RecipeServingPreferenceUpdate,
    UserPreferences,
    UserPreferencesOut,
    UserPreferencesUpdate,
)
from api.routes.context import get_active_household_id
from api.routes.recipes import _recipe_filter
from api.services.allergen_rechecks import ensure_allergen_checks, publish_checking_recipes_changed, user_recipe_ids
from api.taxonomy import DISH_TYPES
from api.users import User, current_active_user

router = APIRouter(prefix="/preferences", tags=["preferences"])


def _new_preferences(user_id: object) -> UserPreferences:
    return UserPreferences(user_id=user_id)


@router.get("", response_model=UserPreferencesOut)
async def get_preferences(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> UserPreferencesOut:
    result = await session.execute(
        select(UserPreferences).where(UserPreferences.user_id == user.id)
    )
    prefs = result.scalar_one_or_none()
    if prefs is None:
        return UserPreferencesOut(
            week_start_day=1,
            auto_substitute=False,
            personal_allergens=None,
            language="en",
        )
    return UserPreferencesOut.model_validate(prefs)


@router.put("", response_model=UserPreferencesOut)
async def update_preferences(
    body: UserPreferencesUpdate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> UserPreferencesOut:
    started_avoiding = False
    result = await session.execute(
        select(UserPreferences).where(UserPreferences.user_id == user.id)
    )
    prefs = result.scalar_one_or_none()
    consent_before = prefs.ai_consent if prefs is not None and body.ai_consent is not None else None
    if prefs is None:
        prefs = _new_preferences(user.id)
        if body.week_start_day is not None:
            prefs.week_start_day = body.week_start_day
        if body.auto_substitute is not None:
            prefs.auto_substitute = body.auto_substitute
        if body.personal_allergens is not None:
            prefs.personal_allergens = body.personal_allergens
            started_avoiding = bool(body.personal_allergens)
        if body.language is not None:
            prefs.language = body.language
        if body.unit_system is not None:
            prefs.unit_system = body.unit_system
        if body.shopping_categories is not None:
            prefs.shopping_categories = body.shopping_categories
        if body.show_completed_shopping_items is not None:
            prefs.show_completed_shopping_items = body.show_completed_shopping_items
        if body.analytics_consent is not None:
            prefs.analytics_consent = body.analytics_consent
        if body.ai_consent is not None:
            prefs.ai_consent = body.ai_consent
        if body.notify_household_activity is not None:
            prefs.notify_household_activity = body.notify_household_activity
        session.add(prefs)
    else:
        if body.week_start_day is not None:
            prefs.week_start_day = body.week_start_day
        if body.auto_substitute is not None:
            prefs.auto_substitute = body.auto_substitute
        if body.personal_allergens is not None:
            started_avoiding = not prefs.personal_allergens and bool(body.personal_allergens)
            prefs.personal_allergens = body.personal_allergens
        if body.language is not None:
            prefs.language = body.language
        if body.unit_system is not None:
            prefs.unit_system = body.unit_system
        if body.shopping_categories is not None:
            prefs.shopping_categories = body.shopping_categories
        if body.show_completed_shopping_items is not None:
            prefs.show_completed_shopping_items = body.show_completed_shopping_items
        if body.analytics_consent is not None:
            prefs.analytics_consent = body.analytics_consent
        if body.ai_consent is not None:
            prefs.ai_consent = body.ai_consent
        if body.notify_household_activity is not None:
            prefs.notify_household_activity = body.notify_household_activity

    checks_queued = 0
    if started_avoiding:
        await session.flush()
        checks_queued = await ensure_allergen_checks(session, await user_recipe_ids(session, user.id))
    await session.commit()
    await session.refresh(prefs)
    if body.ai_consent is not None and body.ai_consent != consent_before:
        await publish_checking_recipes_changed(session, user.id)
    out = UserPreferencesOut.model_validate(prefs)
    out.checks_queued = checks_queued
    return out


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
