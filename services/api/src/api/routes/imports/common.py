import uuid

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import HouseholdMember, ImportJob
from api.users import User


async def _authorize_action(
    job: ImportJob,
    user: User,
    session: AsyncSession,
) -> None:
    if job.household_id is None:
        if job.user_id != user.id:
            raise HTTPException(status_code=403, detail="not_a_household_member")
        return
    member = await session.get(HouseholdMember, {"household_id": job.household_id, "user_id": user.id})
    if member is None:
        raise HTTPException(status_code=403, detail="not_a_household_member")


async def _action_job(job_id: uuid.UUID, user: User, session: AsyncSession) -> ImportJob:
    job = await session.scalar(select(ImportJob).where(ImportJob.id == job_id).with_for_update())
    if job is None:
        raise HTTPException(status_code=404, detail="import_job_not_found")
    await _authorize_action(job, user, session)
    return job
