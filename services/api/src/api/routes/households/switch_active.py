import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.users import User, current_active_user
from api.routes.households.common import _require_member

router = APIRouter()


class SwitchHouseholdRequest(BaseModel):
    household_id: uuid.UUID | None


@router.patch("/me/active-household")
async def switch_active_household(
    body: SwitchHouseholdRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    if body.household_id is not None:
        await _require_member(session, body.household_id, user.id)
    user.active_household_id = body.household_id
    session.add(user)
    await session.commit()
    return {"active_household_id": str(body.household_id) if body.household_id else None}
