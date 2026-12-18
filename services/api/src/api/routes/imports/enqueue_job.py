import base64
import binascii
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import CapturedHtmlSubmit, ImportJob, ImportJobCreate, ImportJobOut, ImportJobStatus
from api.routes.context import get_active_household_id
from api.services import ai_consent, captured_pages
from api.services.extraction_v2.production import is_html_source
from api.showcase_limits import IMPORT_BUCKET
from api.user_limits import IMPORTS, enforce_user_quota
from api.users import User, current_active_user
from api.services.import_jobs import _ACTIVE_STATUSES, _creator_name, _event_for_job, _job_out


router = APIRouter()


_MAX_IMAGE_BYTES = 8 * 1024 * 1024


_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}


def _validate_input(body: ImportJobCreate) -> None:
    value = body.input
    if body.kind == "url" and isinstance(value.get("url"), str) and value["url"].strip():
        return
    if body.kind == "text" and isinstance(value.get("text"), str) and value["text"].strip():
        return
    if body.kind == "image" and isinstance(value.get("image_base64"), str):
        encoded = value["image_base64"]
        if value.get("mime_type", "image/jpeg") in _IMAGE_MIME_TYPES and len(encoded) <= ((_MAX_IMAGE_BYTES + 2) // 3) * 4:
            try:
                image = base64.b64decode(encoded, validate=True)
            except (ValueError, binascii.Error):
                pass
            else:
                if 0 < len(image) <= _MAX_IMAGE_BYTES:
                    return
    raise HTTPException(status_code=422, detail="invalid_import_input")


def _page_to_import(body: ImportJobCreate) -> CapturedHtmlSubmit | None:
    """The shared page, checked. Social links are read through their own API, so a page is no use there."""
    page = body.captured_page
    if page is None:
        return None
    if body.kind != "url":
        raise HTTPException(status_code=422, detail="invalid_captured_html")
    captured_pages.validate_captured_page(page, body.input["url"])
    return page if is_html_source(body.input["url"]) else None


@router.post("/jobs", response_model=ImportJobOut, status_code=201)
async def enqueue_import_job(
    body: ImportJobCreate,
    response: Response,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
    request: Request = None,  # type: ignore[assignment]  # injected by FastAPI; optional for direct calls
) -> ImportJobOut:
    _validate_input(body)
    page = _page_to_import(body)
    existing = await session.scalar(
        select(ImportJob).where(
            ImportJob.user_id == user.id,
            ImportJob.idempotency_key == body.idempotency_key,
        )
    )
    if existing is not None:
        response.status_code = 200
        return _job_out(existing, await _creator_name(session, existing.user_id))

    if not await ai_consent.user_allows_ai(session, user.id, request):
        raise HTTPException(status_code=403, detail=ai_consent.AI_CONSENT_REQUIRED)
    if page is not None:
        await captured_pages.lock_page(session, user.id, household_id, body.input["url"])
        active = await captured_pages.find_active_page_job(session, user.id, household_id, body.input["url"])
        if active is not None:
            response.status_code = 200
            return _job_out(active, await _creator_name(session, active.user_id))
    active_count = await session.scalar(
        select(func.count()).select_from(ImportJob).where(
            ImportJob.user_id == user.id,
            ImportJob.status.in_(_ACTIVE_STATUSES),
        )
    )
    if (active_count or 0) >= 20:
        raise HTTPException(status_code=429, detail="import_queue_full")
    # After the idempotency replay above, so a repeated tap never consumes quota twice.
    if request is not None:
        enforce_user_quota(IMPORTS, request, user, IMPORT_BUCKET)

    job_input = captured_pages.without_capture_fields(body.input)
    job = ImportJob(
        user_id=user.id,
        household_id=household_id,
        idempotency_key=body.idempotency_key,
        status=ImportJobStatus.PENDING,
        kind=body.kind,
        input=job_input if page is None else captured_pages.with_shared_page(job_input, page),
        model=body.model,
        entry_point=body.entry_point,
        next_attempt_at=datetime.utcnow(),
    )
    if page is not None:
        await captured_pages.replace_blocked_jobs(session, job, body.input["url"])
    session.add(job)
    await session.flush()
    await _event_for_job(session, job, "import_job.created")
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        existing = await session.scalar(
            select(ImportJob).where(ImportJob.user_id == user.id, ImportJob.idempotency_key == body.idempotency_key)
        )
        if existing is None:
            raise
        response.status_code = 200
        return _job_out(existing, await _creator_name(session, existing.user_id))
    return _job_out(job, user.nickname)
