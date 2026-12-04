import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import ImportJobOut, ImportJobStatus
from api.users import User, current_active_user
from api.services.import_jobs import _ACTIVE_STATUSES, _creator_name, _event_for_job, _job_out
from api.routes.imports.common import _action_job


router = APIRouter()


@router.post("/jobs/{job_id}/cancel", response_model=ImportJobOut)
async def cancel_import_job(job_id: uuid.UUID, user: User = Depends(current_active_user), session: AsyncSession = Depends(get_async_session)) -> ImportJobOut:
    from api.services import linked_recipes

    job = await _action_job(job_id, user, session)
    if job.status not in _ACTIVE_STATUSES:
        raise HTTPException(status_code=409, detail="import_job_cannot_cancel")
    if job.status == ImportJobStatus.AWAITING_CHILDREN:
        await linked_recipes.cancel_awaiting_parent(session, job)
        await session.commit()
        return _job_out(job, await _creator_name(session, job.user_id))
    job.status = ImportJobStatus.CANCELLED
    job.progress_step = None
    job.input = {}
    job.next_attempt_at = None
    job.updated_at = datetime.utcnow()
    await _event_for_job(session, job, "import_job.cancelled")
    await linked_recipes.finalize_parent_of_child(session, job)
    await session.commit()
    return _job_out(job, await _creator_name(session, job.user_id))
