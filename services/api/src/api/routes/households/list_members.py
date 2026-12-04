import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdMember
from api.users import User, current_active_user
from api.routes.households.common import MemberOut, _require_member

router = APIRouter()


@router.get("/households/{household_id}/members", response_model=list[MemberOut])
async def list_members(
    household_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[MemberOut]:
    await _require_member(session, household_id, user.id)
    result = await session.execute(
        select(HouseholdMember, User)
        .join(User, User.id == HouseholdMember.user_id)
        .where(HouseholdMember.household_id == household_id)
        .order_by(HouseholdMember.joined_at)
    )
    return [
        MemberOut(
            user_id=m.user_id,
            email=u.email,
            nickname=u.nickname,
            joined_at=m.joined_at,
            role=m.role,
        )
        for m, u in result.all()
    ]
