import uuid
from datetime import date as DateType

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import MealPlanEntry, MealPlanEntryOut
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.users import User, current_active_user
from api.routes.meal_plan.common import _parse_date, _entry_order


router = APIRouter()


def _next_entry_statement(household_id: uuid.UUID, from_date: DateType):
    where = and_(
        MealPlanEntry.household_id == household_id,
        MealPlanEntry.date >= from_date,
    )
    return select(MealPlanEntry).where(where).order_by(*_entry_order()).limit(1)


@router.get("/next", response_model=MealPlanEntryOut | None)
async def get_next_meal_plan_entry(
    from_: str = Query(alias="from"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> MealPlanEntryOut | None:
    from_date = _parse_date(from_)
    statement = _next_entry_statement(household_id, from_date)
    result = await session.execute(statement)
    entry = result.scalar_one_or_none()

    return (await ai_consent.mask_entries(session, [MealPlanEntryOut.model_validate(entry)]))[0] if entry is not None else None
