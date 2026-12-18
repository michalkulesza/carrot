import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import CapturedHtmlSubmit, ImportJobOut, ImportJobStatus
from api.services import ai_consent, captured_pages
from api.showcase_limits import IMPORT_BUCKET
from api.user_limits import IMPORTS, user_quota
from api.users import User, current_active_user
from api.services.import_jobs import _creator_name, _event_for_job, _job_out, is_device_capture_eligible
from api.routes.imports.common import _action_job


router = APIRouter()


@router.post("/jobs/{job_id}/captured-html", response_model=ImportJobOut, dependencies=[Depends(ai_consent.require_ai_consent), Depends(user_quota(IMPORTS, IMPORT_BUCKET))])
async def submit_captured_html(
    job_id: uuid.UUID,
    body: CapturedHtmlSubmit,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> ImportJobOut:
    job = await _action_job(job_id, user, session)
    if not is_device_capture_eligible(job):
        raise HTTPException(status_code=409, detail="import_job_cannot_accept_capture")
    captured_pages.validate_captured_page(body, job.input["url"])
    job.input = captured_pages.with_captured_page(job.input, body)
    job.status = ImportJobStatus.PENDING
    job.progress_step = None
    job.failure_code = None
    job.failure_stage = None
    job.outcome = None
    job.diagnostic_error = None
    job.retry_count = 0
    job.started_at = None
    job.next_attempt_at = datetime.utcnow()
    job.updated_at = datetime.utcnow()
    await _event_for_job(session, job, "import_job.created")
    await session.commit()
    return _job_out(job, await _creator_name(session, job.user_id))
