import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember
from api.routes.households.common import MemberOut, _require_admin
from api.users import User, current_active_user

router = APIRouter()


@router.post("/households/{household_id}/members/{user_id}/demote", response_model=MemberOut)
async def demote_member(
    household_id: uuid.UUID,
    user_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> MemberOut:
    """An admin steps down to member. Admins have equal standing (there is no creator concept),
    so nobody can demote another admin, and the last admin can't step down."""
    await _require_admin(session, household_id, user.id)
    if user_id != user.id:
        raise HTTPException(status_code=403, detail="Admins can only step down themselves")

    admin_count = await session.scalar(
        select(func.count()).select_from(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.role == "admin",
        )
    )
    if (admin_count or 0) <= 1:
        raise HTTPException(status_code=400, detail="Cannot demote the last admin")

    member = await session.get(HouseholdMember, {"household_id": household_id, "user_id": user_id})
    if member is None:
        raise HTTPException(status_code=404, detail="Not a member")
    member.role = "member"
    await session.commit()
    return MemberOut(
        user_id=member.user_id,
        email=user.email,
        nickname=user.nickname,
        joined_at=member.joined_at,
        role=member.role,
    )
