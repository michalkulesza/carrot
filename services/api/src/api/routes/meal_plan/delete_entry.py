import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.routes.meal_plan.common import _publish_change, _parse_date, _entries_on


router = APIRouter()


@router.delete("/{date_str}", status_code=204)
async def delete_meal_plan_entry(
    date_str: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    date = _parse_date(date_str)

    entries = await _entries_on(session, household_id, date)
    if not entries:
        raise HTTPException(status_code=404, detail="Entry not found")
    for entry in entries:
        await session.delete(entry)
    await session.commit()

    await _publish_change(user, household_id, date_str)
