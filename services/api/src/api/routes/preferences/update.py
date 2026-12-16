from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import UserPreferences, UserPreferencesOut, UserPreferencesUpdate
from api.routes.preferences.common import _new_preferences
from api.services.allergen_rechecks import ensure_allergen_checks, publish_checking_recipes_changed, user_recipe_ids
from api.users import User, current_active_user

router = APIRouter()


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
