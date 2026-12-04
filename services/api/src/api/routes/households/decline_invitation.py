import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdInvitation, InvitationStatus
from api.services import push as push_svc
from api.users import User, current_active_user

router = APIRouter()


@router.post("/invitations/{invitation_id}/decline", status_code=204)
async def decline_invitation(
    invitation_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    inv = await session.get(HouseholdInvitation, invitation_id)
    if not inv or inv.invited_user_id != user.id or inv.status != InvitationStatus.PENDING:
        raise HTTPException(status_code=404, detail="Invitation not found")

    inv.status = InvitationStatus.DECLINED
    await session.commit()
    background_tasks.add_task(push_svc.retract_in_background, user.id, collapse_id=f"invite:{invitation_id}")
