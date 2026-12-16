import uuid
from datetime import date as DateType

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _parse_date, _entry_order


router = APIRouter()


def _next_day_statement(household_id: uuid.UUID, from_date: DateType):
    next_date = (
        select(func.min(MealPlanEntry.date))
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.date >= from_date,
        )
        .scalar_subquery()
    )
    where = and_(
        MealPlanEntry.household_id == household_id,
        MealPlanEntry.date == next_date,
    )

    return select(MealPlanEntry).where(where).order_by(*_entry_order())


@router.get("/next-day", response_model=list[MealPlanEntryOut])
async def get_next_meal_plan_day(
    from_: str = Query(alias="from"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[MealPlanEntryOut]:
    from_date = _parse_date(from_)
    statement = _next_day_statement(household_id, from_date)
    result = await session.execute(statement)

    return await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(e) for e in result.scalars().all()])
