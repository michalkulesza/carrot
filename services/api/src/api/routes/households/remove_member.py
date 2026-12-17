import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import _detach_and_notify, _require_admin

router = APIRouter()


@router.delete("/households/{household_id}/members/{user_id}", status_code=204)
async def remove_member(
    household_id: uuid.UUID,
    user_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    await _require_admin(session, household_id, user.id)
    target = await session.get(HouseholdMember, {"household_id": household_id, "user_id": user_id})
    if target is None:
        raise HTTPException(status_code=404, detail="Not a member")
    # Admins have equal standing; an admin leaves via /leave, never by being removed.
    if target.role == "admin":
        raise HTTPException(status_code=403, detail="Admins cannot be removed")
    await _detach_and_notify(session, background_tasks, household_id, user_id)
