import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut, MealPlanMoveRequest
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _publish_change, _parse_date, _move_entries


router = APIRouter()


@router.post("/entries/{entry_id}/move", response_model=MealPlanEntryOut)
async def move_meal_plan_entry_by_id(
    entry_id: uuid.UUID,
    body: MealPlanMoveRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> MealPlanEntryOut:
    to_date = _parse_date(body.to)

    result = await session.execute(
        select(MealPlanEntry).where(
            MealPlanEntry.id == entry_id, MealPlanEntry.household_id == household_id
        )
    )
    source = result.scalar_one_or_none()
    if source is None:
        raise HTTPException(status_code=404, detail="Entry not found")
    if source.date == to_date:
        return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(source)]))[0]

    from_str = source.date.isoformat()
    [moved] = await _move_entries(session, household_id, [source], to_date)
    await session.commit()
    await session.refresh(moved)

    await _publish_change(user, household_id, from_str, body.to)

    return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(moved)]))[0]
