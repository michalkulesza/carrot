import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdInvitation, HouseholdMember, InvitationStatus, UserPreferences
from api.services import push as push_svc
from api.users import User, current_active_user
from api.rate_limit import enforce_rate_limit
from api.routes.households.common import (
    INVITE_HOUSEHOLD_LIMITS,
    INVITE_USER_LIMITS,
    _require_member,
    email_display_name,
)

router = APIRouter()


class InviteRequest(BaseModel):
    email: EmailStr = Field(max_length=320)


async def _first_preferred_language(session: AsyncSession, user_ids: list[uuid.UUID]) -> str | None:
    for candidate_id in user_ids:
        language = await session.scalar(
            select(UserPreferences.language).where(UserPreferences.user_id == candidate_id)
        )
        if language:
            return language
    return None


@router.post("/households/{household_id}/invitations", status_code=201)
async def invite_user(
    household_id: uuid.UUID,
    body: InviteRequest,
    background_tasks: BackgroundTasks,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> dict:
    from api.services.email import send_household_invitation

    await _require_member(session, household_id, user.id)
    enforce_rate_limit(
        (f"household-invite:user:{user.id}", INVITE_USER_LIMITS),
        (f"household-invite:household:{household_id}", INVITE_HOUSEHOLD_LIMITS),
        detail="TOO_MANY_REQUESTS",
    )

    household = await session.scalar(select(Household).where(Household.id == household_id))
    if household is None:
        raise HTTPException(status_code=404, detail="Household not found")

    # The response never reveals whether the address belongs to a user, is already a member
    # or already has a pending invitation: those cases just skip creating/sending anything.
    email = str(body.email).lower().strip()
    inviter_name = email_display_name(user.nickname or user.email)
    household_name = email_display_name(household.name)
    invitation_id: uuid.UUID | None = None
    target_id: uuid.UUID | None = None
    created = False

    target = await session.scalar(select(User).where(User.email == email))

    if target is not None:
        already_member = await session.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == target.id,
            )
        )
        pending = await session.scalar(
            select(HouseholdInvitation).where(
                HouseholdInvitation.household_id == household_id,
                HouseholdInvitation.invited_user_id == target.id,
                HouseholdInvitation.status == InvitationStatus.PENDING,
            )
        )
        if target.id != user.id and already_member is None and pending is None:
            invitation = HouseholdInvitation(
                household_id=household_id,
                invited_user_id=target.id,
                invited_email=email,
                invited_by_user_id=user.id,
                status=InvitationStatus.PENDING,
            )
            session.add(invitation)
            await session.flush()
            invitation_id = invitation.id
            target_id = target.id
            created = True
    else:
        pending_email = await session.scalar(
            select(HouseholdInvitation).where(
                HouseholdInvitation.household_id == household_id,
                HouseholdInvitation.invited_email == email,
                HouseholdInvitation.invited_user_id.is_(None),
                HouseholdInvitation.status == InvitationStatus.PENDING,
            )
        )
        if pending_email is None:
            session.add(HouseholdInvitation(
                household_id=household_id,
                invited_user_id=None,
                invited_email=email,
                invited_by_user_id=user.id,
                status=InvitationStatus.PENDING,
            ))
            created = True

    await session.commit()
    if invitation_id is not None and target_id is not None:
        background_tasks.add_task(
            push_svc.notify_user_in_background,
            target_id,
            kind="household_invitation",
            title_key="household_invitation_title",
            body_key="household_invitation_body",
            params={"inviter": inviter_name, "household": household_name},
            data={"invitation_id": str(invitation_id), "household_id": str(household_id)},
            collapse_id=f"invite:{invitation_id}",
            thread_id="household",
        )
    if created:
        candidate_ids = [user.id] if target_id is None else [target_id, user.id]
        language = await _first_preferred_language(session, candidate_ids)
        await send_household_invitation(email, household_name, inviter_name, language)
    return {"detail": "Invitation sent"}
