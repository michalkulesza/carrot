from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import HouseholdOut, _households_out

router = APIRouter()


@router.get("/households", response_model=list[HouseholdOut])
async def list_my_households(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[HouseholdOut]:
    result = await session.execute(
        select(Household)
        .join(HouseholdMember, HouseholdMember.household_id == Household.id)
        .where(HouseholdMember.user_id == user.id)
        .order_by(Household.created_at)
    )
    return await _households_out(session, list(result.scalars().all()))
