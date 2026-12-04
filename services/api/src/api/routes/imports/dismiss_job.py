import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import ImportJobStatus
from api.users import User, current_active_user
from api.services.import_jobs import _event_for_job
from api.routes.imports.common import _action_job


router = APIRouter()


@router.post("/jobs/{job_id}/dismiss", status_code=204)
async def dismiss_import_job(job_id: uuid.UUID, user: User = Depends(current_active_user), session: AsyncSession = Depends(get_async_session)) -> None:
    job = await _action_job(job_id, user, session)
    if job.status != ImportJobStatus.FAILED:
        raise HTTPException(status_code=409, detail="import_job_cannot_dismiss")
    job.dismissed_at = datetime.utcnow()
    job.input = {}
    job.updated_at = datetime.utcnow()
    await _event_for_job(session, job, "import_job.dismissed")
    await session.commit()
