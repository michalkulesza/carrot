import calendar as cal
import uuid
from datetime import date as DateType

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _entry_order


router = APIRouter()


@router.get("", response_model=list[MealPlanEntryOut])
async def list_meal_plan(
    month: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[MealPlanEntryOut]:
    try:
        year, m = int(month.split("-")[0]), int(month.split("-")[1])
    except (ValueError, IndexError):
        raise HTTPException(status_code=400, detail="Invalid month format, use YYYY-MM")

    last_day = cal.monthrange(year, m)[1]
    start = DateType(year, m, 1)
    end = DateType(year, m, last_day)

    where = and_(
        MealPlanEntry.household_id == household_id,
        MealPlanEntry.date >= start,
        MealPlanEntry.date <= end,
    )

    result = await session.execute(
        select(MealPlanEntry).where(where).order_by(*_entry_order())
    )
    return await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(e) for e in result.scalars().all()])
