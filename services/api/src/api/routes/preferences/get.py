from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import UserPreferences, UserPreferencesOut
from api.users import User, current_active_user

router = APIRouter()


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
