import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import ImportFailureCode, ImportJobOut, ImportJobStatus
from api.services import ai_consent
from api.showcase_limits import IMPORT_BUCKET
from api.user_limits import IMPORTS, user_quota
from api.users import User, current_active_user
from api.services.import_jobs import _creator_name, _event_for_job, _job_out
from api.routes.imports.common import _action_job


router = APIRouter()


@router.post("/jobs/{job_id}/import-anyway", response_model=ImportJobOut, dependencies=[Depends(ai_consent.require_ai_consent), Depends(user_quota(IMPORTS, IMPORT_BUCKET))])
async def import_anyway(job_id: uuid.UUID, user: User = Depends(current_active_user), session: AsyncSession = Depends(get_async_session)) -> ImportJobOut:
    job = await _action_job(job_id, user, session)
    if job.status != ImportJobStatus.FAILED or job.failure_code != ImportFailureCode.DUPLICATE_RECIPE or not job.input:
        raise HTTPException(status_code=409, detail="import_job_cannot_import_anyway")
    job.input = {**job.input, "allow_duplicate": True}
    job.status = ImportJobStatus.PENDING
    job.progress_step = None
    job.failure_code = None
    job.duplicate_recipe_id = None
    job.diagnostic_error = None
    job.retry_count = 0
    job.started_at = None
    job.next_attempt_at = datetime.utcnow()
    job.updated_at = datetime.utcnow()
    await _event_for_job(session, job, "import_job.created")
    await session.commit()
    return _job_out(job, await _creator_name(session, job.user_id))
