import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdMember
from api.rate_limit import Limit, client_ip, enforce_rate_limit
from api.users import User, current_active_user
from api.services.allergen_rechecks import ensure_after_joining

router = APIRouter()


_JOIN_USER_LIMITS = (Limit(10, 60 * 60),)
_JOIN_IP_LIMITS = (Limit(20, 60 * 60),)


class JoinRequest(BaseModel):
    code: str = Field(max_length=16)


def _check_join_rate_limit(user_id: uuid.UUID, request: Request) -> None:
    """Per-user and per-client-IP buckets (in-process, see api.rate_limit)."""
    enforce_rate_limit(
        (f"household-join:user:{user_id}", _JOIN_USER_LIMITS),
        (f"household-join:ip:{client_ip(request)}", _JOIN_IP_LIMITS),
        detail="Too many join attempts, try again later",
    )


@router.post("/households/join")
async def join_household(
    body: JoinRequest,
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    _check_join_rate_limit(user.id, request)

    # Lookup is an indexed DB equality query, so a constant-time compare isn't applicable;
    # the rate limits above are what bound code guessing.
    normalized_code = body.code.strip().upper().replace("-", "")
    household = await session.scalar(select(Household).where(Household.invite_code == normalized_code))
    if household is None:
        raise HTTPException(status_code=404, detail="Invalid invite code")

    existing = await session.execute(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household.id,
            HouseholdMember.user_id == user.id,
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=400, detail="Already a member of this household")

    session.add(HouseholdMember(household_id=household.id, user_id=user.id, role="member"))
    user.active_household_id = household.id
    session.add(user)
    await session.flush()
    await ensure_after_joining(session, household.id, user.id)
    await session.commit()
    return {"active_household_id": str(household.id)}
