from __future__ import annotations

import secrets
import string
import uuid
from datetime import datetime

from pydantic import BaseModel
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Household, HouseholdInvitation, InvitationStatus
from api.users import User


async def claim_email_invitations(session: AsyncSession, user: User) -> None:
    await session.execute(
        update(HouseholdInvitation)
        .where(HouseholdInvitation.invited_email == user.email.lower())
        .where(HouseholdInvitation.status == InvitationStatus.PENDING)
        .where(HouseholdInvitation.invited_user_id.is_(None))
        .values(invited_user_id=user.id)
    )


_INVITE_CODE_ALPHABET = string.ascii_uppercase + string.digits


class InvitationOut(BaseModel):
    id: uuid.UUID
    household_id: uuid.UUID
    household_name: str
    invited_by_email: str
    invited_by_nickname: str | None
    created_at: datetime


async def generate_invite_code(session: AsyncSession) -> str:
    while True:
        candidate = "".join(secrets.choice(_INVITE_CODE_ALPHABET) for _ in range(8))
        existing = await session.scalar(select(Household.id).where(Household.invite_code == candidate))
        if existing is None:
            return candidate


async def pending_invitations_out(session: AsyncSession, *conditions) -> list[InvitationOut]:
    result = await session.execute(
        select(HouseholdInvitation, Household, User)
        .join(Household, Household.id == HouseholdInvitation.household_id)
        .join(User, User.id == HouseholdInvitation.invited_by_user_id)
        .where(HouseholdInvitation.status == InvitationStatus.PENDING, *conditions)
        .order_by(HouseholdInvitation.created_at.desc())
    )
    return [
        InvitationOut(
            id=inv.id,
            household_id=inv.household_id,
            household_name=h.name,
            invited_by_email=inviter.email,
            invited_by_nickname=inviter.nickname,
            created_at=inv.created_at,
        )
        for inv, h, inviter in result.all()
    ]
