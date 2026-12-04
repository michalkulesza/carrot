import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household
from api.users import User, current_active_user
from api.routes.households.common import HouseholdOut, _household_out, _require_member

router = APIRouter()


@router.get("/households/{household_id}", response_model=HouseholdOut)
async def get_household(
    household_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> HouseholdOut:
    await _require_member(session, household_id, user.id)
    household = await session.get(Household, household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Household not found")
    return await _household_out(session, household)
