from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdInvitation
from api.users import User, current_active_user
from api.services.invitations import InvitationOut, pending_invitations_out

router = APIRouter()


@router.get("/invitations", response_model=list[InvitationOut])
async def list_my_invitations(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[InvitationOut]:
    return await pending_invitations_out(session, HouseholdInvitation.invited_user_id == user.id)
