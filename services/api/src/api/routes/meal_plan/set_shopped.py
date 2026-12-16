import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut, MealPlanShoppedRequest
from api.routes.context import get_active_household_id
from api.routes.meal_plan.common import _publish_change
from api.services import ai_consent
from api.users import User, current_active_user


router = APIRouter()


@router.put("/entries/{entry_id}/shopped", response_model=MealPlanEntryOut)
async def set_meal_plan_entry_shopped(
    entry_id: uuid.UUID,
    body: MealPlanShoppedRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> MealPlanEntryOut:
    result = await session.execute(
        select(MealPlanEntry).where(
            MealPlanEntry.id == entry_id, MealPlanEntry.household_id == household_id
        )
    )
    entry = result.scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=404, detail="Entry not found")

    is_shopped = entry.shopped_at is not None
    if is_shopped == body.shopped:
        return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry)]))[0]

    entry.shopped_at = datetime.now(timezone.utc) if body.shopped else None
    await session.commit()
    await session.refresh(entry)

    await _publish_change(user, household_id, entry.date.isoformat())

    return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry)]))[0]
