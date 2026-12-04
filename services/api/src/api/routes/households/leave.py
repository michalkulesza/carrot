import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import _detach_and_notify

router = APIRouter()


@router.post("/households/{household_id}/leave", status_code=204)
async def leave_household(
    household_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    member = await session.get(HouseholdMember, {"household_id": household_id, "user_id": user.id})
    if member is None:
        raise HTTPException(status_code=404, detail="Not a member")
    await _detach_and_notify(session, background_tasks, household_id, user.id)
