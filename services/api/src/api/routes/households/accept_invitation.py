import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdInvitation, HouseholdMember, InvitationStatus
from api.services import push as push_svc
from api.users import User, current_active_user
from api.services.allergen_rechecks import ensure_after_joining

router = APIRouter()


@router.post("/invitations/{invitation_id}/accept", status_code=200)
async def accept_invitation(
    invitation_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    inv = await session.get(HouseholdInvitation, invitation_id)
    if not inv or inv.invited_user_id != user.id or inv.status != InvitationStatus.PENDING:
        raise HTTPException(status_code=404, detail="Invitation not found")

    inv.status = InvitationStatus.ACCEPTED
    session.add(HouseholdMember(household_id=inv.household_id, user_id=user.id, role="member"))
    user.active_household_id = inv.household_id
    session.add(user)

    household_id = inv.household_id
    await session.flush()
    await ensure_after_joining(session, household_id, user.id)
    await session.commit()
    background_tasks.add_task(push_svc.retract_in_background, user.id, collapse_id=f"invite:{invitation_id}")
    return {"active_household_id": str(household_id)}
