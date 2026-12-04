import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import MemberOut, _require_admin

router = APIRouter()


@router.post("/households/{household_id}/members/{user_id}/promote", response_model=MemberOut)
async def promote_member(
    household_id: uuid.UUID,
    user_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> MemberOut:
    await _require_admin(session, household_id, user.id)
    target_result = await session.execute(
        select(HouseholdMember, User)
        .join(User, User.id == HouseholdMember.user_id)
        .where(HouseholdMember.household_id == household_id, HouseholdMember.user_id == user_id)
    )
    row = target_result.one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Not a member")
    member, target_user = row
    member.role = "admin"
    await session.commit()
    return MemberOut(
        user_id=member.user_id,
        email=target_user.email,
        nickname=target_user.nickname,
        joined_at=member.joined_at,
        role=member.role,
    )
