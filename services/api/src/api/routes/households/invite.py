import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Household, HouseholdInvitation, HouseholdMember, InvitationStatus, UserPreferences
from api.services import push as push_svc
from api.users import User, current_active_user
from api.routes.households.common import _require_member

router = APIRouter()


class InviteRequest(BaseModel):
    email: str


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

    household_result = await session.execute(
        select(Household).where(Household.id == household_id)
    )
    household = household_result.scalar_one_or_none()
    if household is None:
        raise HTTPException(status_code=404, detail="Household not found")

    email = body.email.lower().strip()
    inviter_name = user.nickname or user.email
    household_name = household.name
    invitation_id: uuid.UUID | None = None
    target_id: uuid.UUID | None = None

    target_result = await session.execute(
        select(User).where(User.email == email)
    )
    target = target_result.scalar_one_or_none()

    if target is not None:
        if target.id == user.id:
            raise HTTPException(status_code=400, detail="Cannot invite yourself")

        already_member = await session.execute(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == target.id,
            )
        )
        if already_member.scalar_one_or_none() is not None:
            raise HTTPException(status_code=400, detail="User is already a member")

        pending = await session.execute(
            select(HouseholdInvitation).where(
                HouseholdInvitation.household_id == household_id,
                HouseholdInvitation.invited_user_id == target.id,
                HouseholdInvitation.status == InvitationStatus.PENDING,
            )
        )
        if pending.scalar_one_or_none() is not None:
            raise HTTPException(status_code=400, detail="Invitation already pending")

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
    else:
        pending_email = await session.execute(
            select(HouseholdInvitation).where(
                HouseholdInvitation.household_id == household_id,
                HouseholdInvitation.invited_email == email,
                HouseholdInvitation.invited_user_id.is_(None),
                HouseholdInvitation.status == InvitationStatus.PENDING,
            )
        )
        if pending_email.scalar_one_or_none() is not None:
            raise HTTPException(status_code=400, detail="Invitation already pending")

        session.add(HouseholdInvitation(
            household_id=household_id,
            invited_user_id=None,
            invited_email=email,
            invited_by_user_id=user.id,
            status=InvitationStatus.PENDING,
        ))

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
    candidate_ids = [user.id] if target_id is None else [target_id, user.id]
    language = await _first_preferred_language(session, candidate_ids)
    await send_household_invitation(email, household_name, inviter_name, language)
    return {"detail": "Invitation sent"}
