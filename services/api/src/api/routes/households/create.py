from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import HouseholdOut, PRESET_COLORS, _household_out
from api.services.invitations import generate_invite_code

router = APIRouter()


class HouseholdCreate(BaseModel):
    name: str = Field(max_length=100)
    color: str = Field(default="#6366f1", max_length=20)


@router.post("/households", response_model=HouseholdOut, status_code=201)
async def create_household(
    body: HouseholdCreate,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> HouseholdOut:
    name = body.name.strip()
    if len(name) < 3:
        raise HTTPException(status_code=400, detail="Household name must be at least 3 characters")
    color = body.color if body.color in PRESET_COLORS else PRESET_COLORS[0]
    invite_code = await generate_invite_code(session)

    household = Household(name=name, color=color, invite_code=invite_code)
    session.add(household)
    await session.flush()

    session.add(HouseholdMember(household_id=household.id, user_id=user.id, role="admin"))

    user.active_household_id = household.id
    session.add(user)

    await session.commit()
    await session.refresh(household)
    return await _household_out(session, household)
