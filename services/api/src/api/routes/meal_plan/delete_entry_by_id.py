import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.routes.meal_plan.common import _publish_change


router = APIRouter()


@router.delete("/entries/{entry_id}", status_code=204)
async def delete_meal_plan_entry_by_id(
    entry_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(MealPlanEntry).where(
            MealPlanEntry.id == entry_id, MealPlanEntry.household_id == household_id
        )
    )
    entry = result.scalar_one_or_none()
    if entry is None:
        return

    date_str = entry.date.isoformat()
    await session.delete(entry)
    await session.commit()

    await _publish_change(user, household_id, date_str)
