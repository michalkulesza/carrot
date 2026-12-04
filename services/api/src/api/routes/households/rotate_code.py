import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household
from api.users import User, current_active_user
from api.routes.households.common import HouseholdOut, _household_out, _require_admin
from api.services.invitations import generate_invite_code

router = APIRouter()


@router.post("/households/{household_id}/rotate-code", response_model=HouseholdOut)
async def rotate_invite_code(
    household_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> HouseholdOut:
    await _require_admin(session, household_id, user.id)
    household = await session.get(Household, household_id)
    if household is None:
        raise HTTPException(status_code=404, detail="Household not found")
    household.invite_code = await generate_invite_code(session)
    await session.commit()
    await session.refresh(household)
    return await _household_out(session, household)
