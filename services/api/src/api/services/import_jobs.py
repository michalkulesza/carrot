import uuid
from datetime import datetime

from sqlalchemy import and_, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import async_session_maker
from api.import_event_notifier import IMPORT_EVENTS_CHANNEL
from api.models import (
    ImportFailureCode,
    ImportJob,
    ImportJobEvent,
    ImportJobKind,
    ImportJobOut,
    ImportJobStatus,
    import_progress_sequence,
)
from api.services.extraction_v2.production import is_html_source
from api.users import User


_ACTIVE_STATUSES = (ImportJobStatus.PENDING, ImportJobStatus.RUNNING, ImportJobStatus.AWAITING_CHILDREN)


_DEVICE_CAPTURE_FAILURE_CODES = {ImportFailureCode.SOURCE_FETCH_FAILED, ImportFailureCode.USER_ACTION_REQUIRED}


def _scope_filter(model, household_id: uuid.UUID, user_id: uuid.UUID):
    return or_(model.household_id == household_id, and_(model.household_id.is_(None), model.user_id == user_id))


def is_device_capture_eligible(job: ImportJob) -> bool:
    url = (job.input or {}).get("url")
    return bool(
        job.kind == ImportJobKind.URL
        and job.status == ImportJobStatus.FAILED
        and job.dismissed_at is None
        and not (job.input or {}).get("device_capture_used")
        and job.failure_code in _DEVICE_CAPTURE_FAILURE_CODES
        and isinstance(url, str)
        and is_html_source(url)
    )


def _job_out(job: ImportJob, creator_name: str | None) -> ImportJobOut:
    source_url = job.input.get("url") if job.kind == "url" else None
    status = ImportJobStatus.RUNNING if job.status == ImportJobStatus.AWAITING_CHILDREN else job.status
    progress_step = progress_step_index = progress_step_count = None
    if job.status in (ImportJobStatus.RUNNING, ImportJobStatus.AWAITING_CHILDREN) and job.progress_step:
        sequence = import_progress_sequence(job.kind, job.status)
        if job.progress_step in sequence:
            progress_step = job.progress_step
            progress_step_index = sequence.index(job.progress_step) + 1
            progress_step_count = len(sequence)
    return ImportJobOut(
        id=job.id,
        status=status,
        kind=job.kind,
        source_url=source_url,
        household_id=job.household_id,
        created_by_user_id=job.user_id,
        created_by_name=creator_name,
        result_recipe_id=job.result_recipe_id,
        failure_code=job.failure_code,
        failure_stage=job.failure_stage,
        duplicate_recipe_id=job.duplicate_recipe_id,
        outcome=job.outcome,
        retry_count=job.retry_count,
        next_attempt_at=job.next_attempt_at,
        device_capture_eligible=is_device_capture_eligible(job),
        progress_step=progress_step,
        progress_step_index=progress_step_index,
        progress_step_count=progress_step_count,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


def is_hidden_child(
    child_event_time: datetime | None,
    parent_status: str,
    parent_updated_at: datetime,
) -> bool:
    """A child import is hidden while its parent waits, and for events emitted as the parent finishes."""
    if parent_status == ImportJobStatus.AWAITING_CHILDREN:
        return True
    return child_event_time is not None and parent_status == ImportJobStatus.SUCCEEDED and parent_updated_at >= child_event_time


async def _hidden_child_job_ids(
    session: AsyncSession, jobs: list[ImportJob], event_times: dict[uuid.UUID, datetime] | None = None,
) -> set[uuid.UUID]:
    children = [job for job in jobs if job.parent_recipe_id is not None]
    if not children:
        return set()
    parents = (await session.execute(
        select(ImportJob.result_recipe_id, ImportJob.user_id, ImportJob.status, ImportJob.updated_at).where(
            ImportJob.result_recipe_id.in_({job.parent_recipe_id for job in children}),
            ImportJob.parent_recipe_id.is_(None),
        )
    )).all()
    parent_by_key = {(recipe_id, user_id): (status, updated_at) for recipe_id, user_id, status, updated_at in parents}
    hidden: set[uuid.UUID] = set()
    for child in children:
        parent = parent_by_key.get((child.parent_recipe_id, child.user_id))
        if parent is not None and is_hidden_child((event_times or {}).get(child.id), *parent):
            hidden.add(child.id)
    return hidden


async def _creator_name(session: AsyncSession, user_id: uuid.UUID) -> str | None:
    creator = await session.get(User, user_id)
    return creator.nickname if creator else None


async def _event_for_job(session: AsyncSession, job: ImportJob, event_type: str) -> ImportJobEvent:
    payload = _job_out(job, await _creator_name(session, job.user_id)).model_dump(mode="json")
    event = ImportJobEvent(
        job_id=job.id,
        household_id=job.household_id,
        user_id=job.user_id,
        type=event_type,
        payload=payload,
    )
    session.add(event)
    await session.execute(text("SELECT pg_notify(:channel, '')"), {"channel": IMPORT_EVENTS_CHANNEL})
    return event


async def import_jobs_snapshot(
    session: AsyncSession, household_id: uuid.UUID, user_id: uuid.UUID,
) -> tuple[int, list[dict]]:
    watermark = await session.scalar(select(func.max(ImportJobEvent.id)).where(_scope_filter(ImportJobEvent, household_id, user_id))) or 0
    jobs = list((await session.scalars(
        select(ImportJob)
        .where(
            _scope_filter(ImportJob, household_id, user_id),
            ImportJob.dismissed_at.is_(None),
            ImportJob.status.in_((*_ACTIVE_STATUSES, ImportJobStatus.FAILED)),
        )
        .order_by(ImportJob.created_at)
    )).all())
    hidden = await _hidden_child_job_ids(session, jobs)
    snapshot = [
        _job_out(job, await _creator_name(session, job.user_id)).model_dump(mode="json")
        for job in jobs if job.id not in hidden
    ]
    return watermark, snapshot


def resume_cursor(last_event_id: str | None, watermark: int) -> int:
    try:
        return max(int(last_event_id or "0"), watermark)
    except ValueError:
        return watermark


async def poll_import_events(
    household_id: uuid.UUID, user_id: uuid.UUID, cursor: int,
) -> tuple[int, list[tuple[int, str, dict]]]:
    async with async_session_maker() as event_session:
        rows = list((await event_session.scalars(
            select(ImportJobEvent)
            .where(_scope_filter(ImportJobEvent, household_id, user_id), ImportJobEvent.id > cursor)
            .order_by(ImportJobEvent.id)
            .limit(100)
        )).all())
    if not rows:
        return cursor, []
    async with async_session_maker() as hidden_session:
        event_jobs = list((await hidden_session.scalars(
            select(ImportJob).where(ImportJob.id.in_({row.job_id for row in rows}))
        )).all())
        event_times = {row.job_id: row.created_at for row in rows}
        hidden = await _hidden_child_job_ids(hidden_session, event_jobs, event_times)
    visible = [(row.id, row.type, row.payload) for row in rows if row.job_id not in hidden]
    return rows[-1].id, visible
