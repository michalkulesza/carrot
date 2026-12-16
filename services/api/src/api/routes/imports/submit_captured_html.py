import uuid
from datetime import datetime
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import CapturedHtmlSubmit, ImportJobOut, ImportJobStatus
from api.services import ai_consent
from api.showcase_limits import IMPORT_BUCKET, showcase_quota
from api.users import User, current_active_user
from api.services.import_jobs import _creator_name, _event_for_job, _job_out, is_device_capture_eligible
from api.routes.imports.common import _action_job


router = APIRouter()


_MAX_CAPTURED_HTML_BYTES = 3 * 1024 * 1024


def _hosts_are_related(first: str, second: str) -> bool:
    first_host = (urlsplit(first).hostname or "").casefold().rstrip(".")
    second_host = (urlsplit(second).hostname or "").casefold().rstrip(".")
    if not first_host or not second_host:
        return False
    return first_host == second_host or first_host.endswith(f".{second_host}") or second_host.endswith(f".{first_host}")


@router.post("/jobs/{job_id}/captured-html", response_model=ImportJobOut, dependencies=[Depends(ai_consent.require_ai_consent), Depends(showcase_quota(IMPORT_BUCKET))])
async def submit_captured_html(
    job_id: uuid.UUID,
    body: CapturedHtmlSubmit,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> ImportJobOut:
    job = await _action_job(job_id, user, session)
    if not is_device_capture_eligible(job):
        raise HTTPException(status_code=409, detail="import_job_cannot_accept_capture")
    if len(body.html.encode()) > _MAX_CAPTURED_HTML_BYTES:
        raise HTTPException(status_code=413, detail="captured_html_too_large")
    final_scheme = urlsplit(body.final_url).scheme.lower()
    if not body.html.strip() or final_scheme not in ("http", "https") or not _hosts_are_related(body.final_url, job.input["url"]):
        raise HTTPException(status_code=422, detail="invalid_captured_html")
    job.input = {**job.input, "captured_html": body.html, "captured_final_url": body.final_url, "device_capture_used": True}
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
