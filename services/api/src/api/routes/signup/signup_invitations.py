from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import HouseholdInvitation
from api.routes.signup.common import _decode_signup_token
from api.services.invitations import InvitationOut, pending_invitations_out

router = APIRouter()


class SignupInvitationsRequest(BaseModel):
    token: str


@router.post("/signup-invitations", response_model=list[InvitationOut])
async def signup_invitations(
    body: SignupInvitationsRequest,
    session: AsyncSession = Depends(get_async_session),
) -> list[InvitationOut]:
    email = _decode_signup_token(body.token)

    return await pending_invitations_out(
        session,
        HouseholdInvitation.invited_email == email,
        HouseholdInvitation.invited_user_id.is_(None),
    )
