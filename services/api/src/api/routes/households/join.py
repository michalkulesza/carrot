import uuid
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdMember
from api.users import User, current_active_user
from api.services.allergen_rechecks import ensure_after_joining

router = APIRouter()


_JOIN_RATE_LIMIT = 10
_JOIN_RATE_WINDOW = timedelta(hours=1)


class JoinRequest(BaseModel):
    code: str


# Single-worker design, mirrors api/broadcaster.py's in-memory approach — swap
# for a shared store (Redis/Postgres) if this ever runs multi-worker.
# Hard requirement: see docs/api-single-worker.md.
_join_attempts: dict[uuid.UUID, list[datetime]] = {}


def _check_join_rate_limit(user_id: uuid.UUID) -> None:
    now = datetime.utcnow()
    attempts = [t for t in _join_attempts.get(user_id, []) if now - t < _JOIN_RATE_WINDOW]
    if len(attempts) >= _JOIN_RATE_LIMIT:
        _join_attempts[user_id] = attempts
        raise HTTPException(status_code=429, detail="Too many join attempts, try again later")
    attempts.append(now)
    _join_attempts[user_id] = attempts


@router.post("/households/join")
async def join_household(
    body: JoinRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    _check_join_rate_limit(user.id)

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
