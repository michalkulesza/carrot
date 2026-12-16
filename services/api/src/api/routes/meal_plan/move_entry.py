import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntryOut, MealPlanMoveRequest
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _publish_change, _parse_date, _entries_on, _move_entries


router = APIRouter()


@router.post("/{date_str}/move", response_model=list[MealPlanEntryOut])
async def move_meal_plan_entry(
    date_str: str,
    body: MealPlanMoveRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[MealPlanEntryOut]:
    from_date = _parse_date(date_str)
    to_date = _parse_date(body.to)
    if from_date == to_date:
        raise HTTPException(status_code=400, detail="Source and target dates are the same")

    sources = await _entries_on(session, household_id, from_date)
    if not sources:
        raise HTTPException(status_code=404, detail="Entry not found")

    moved = await _move_entries(session, household_id, sources, to_date)
    await session.commit()
    for entry in moved:
        await session.refresh(entry)

    await _publish_change(user, household_id, date_str, body.to)

    return await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry) for entry in moved])
