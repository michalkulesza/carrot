"""Pages a user captured on their own device and sent with an import. The HTML is untrusted and never logged."""

import uuid
from datetime import datetime
from urllib.parse import urlsplit

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import CapturedHtmlSubmit, ImportFailureCode, ImportJob, ImportJobKind, ImportJobStatus
from api.services.import_jobs import _ACTIVE_STATUSES, _event_for_job
from api.services.source_urls import normalize_source_url

MAX_CAPTURED_HTML_BYTES = 3 * 1024 * 1024

# Only the checked page may set these, never the free-form `input` of a request.
_CAPTURE_INPUT_KEYS = frozenset({"captured_html", "captured_final_url", "device_capture_used", "shared_by_user"})


def _hosts_are_related(first: str, second: str) -> bool:
    first_host = (urlsplit(first).hostname or "").casefold().rstrip(".")
    second_host = (urlsplit(second).hostname or "").casefold().rstrip(".")
    if not first_host or not second_host:
        return False
    return first_host == second_host or first_host.endswith(f".{second_host}") or second_host.endswith(f".{first_host}")


def _is_valid_address(page: CapturedHtmlSubmit, source_url: str) -> bool:
    try:
        return urlsplit(page.final_url).scheme.lower() in ("http", "https") and _hosts_are_related(page.final_url, source_url)
    except ValueError:  # malformed, e.g. "https://[broken"
        return False


def validate_captured_page(page: CapturedHtmlSubmit, source_url: str) -> None:
    if len(page.html.encode()) > MAX_CAPTURED_HTML_BYTES:
        raise HTTPException(status_code=413, detail="captured_html_too_large")
    if not page.html.strip() or not _is_valid_address(page, source_url):
        raise HTTPException(status_code=422, detail="invalid_captured_html")


def without_capture_fields(job_input: dict) -> dict:
    return {key: value for key, value in job_input.items() if key not in _CAPTURE_INPUT_KEYS}


def with_captured_page(job_input: dict, page: CapturedHtmlSubmit) -> dict:
    return {**job_input, "captured_html": page.html, "captured_final_url": page.final_url, "device_capture_used": True}


def with_shared_page(job_input: dict, page: CapturedHtmlSubmit) -> dict:
    """Like a device capture, but marked as the user's own share, which must not be asked for again if it fails."""
    return {**with_captured_page(job_input, page), "shared_by_user": True}


def _page_key(url: str) -> str:
    """Identity of a page across http and https: a link may redirect before the user shares it."""
    return normalize_source_url(url).split("://", 1)[-1]


async def lock_page(session: AsyncSession, user_id: uuid.UUID, household_id: uuid.UUID, url: str) -> None:
    """Serialise shares of one page until the transaction ends, so simultaneous ones see each other's job."""
    await session.execute(
        text("SELECT pg_advisory_xact_lock(hashtext(:key))"),
        {"key": f"captured-page:{user_id}:{household_id}:{_page_key(url)}"},
    )


async def _jobs_for_page(
    session: AsyncSession, user_id: uuid.UUID, household_id: uuid.UUID, url: str, *conditions,
) -> list[ImportJob]:
    source_url = ImportJob.input["url"].as_string()
    rows = (await session.execute(
        select(ImportJob.id, source_url).where(
            ImportJob.user_id == user_id,
            ImportJob.household_id == household_id,
            ImportJob.kind == ImportJobKind.URL,
            ImportJob.dismissed_at.is_(None),
            *conditions,
        )
    )).all()
    key = _page_key(url)
    ids = [job_id for job_id, job_url in rows if job_url and _page_key(job_url) == key]
    if not ids:
        return []
    # Conditions again: the rows may have changed while waiting for their locks.
    return list((await session.scalars(
        select(ImportJob).where(ImportJob.id.in_(ids), *conditions).order_by(ImportJob.created_at).with_for_update()
    )).all())


async def find_active_page_job(
    session: AsyncSession, user_id: uuid.UUID, household_id: uuid.UUID, url: str,
) -> ImportJob | None:
    """An import of this page that is still running and already has its HTML."""
    jobs = await _jobs_for_page(
        session, user_id, household_id, url,
        ImportJob.status.in_(_ACTIVE_STATUSES), ImportJob.input["captured_final_url"].as_string().is_not(None),
    )
    return jobs[0] if jobs else None


async def replace_blocked_jobs(session: AsyncSession, new_job: ImportJob, url: str) -> None:
    """Dismiss this user's blocked imports of the page; `new_job` takes over what the latest one was for."""
    blocked = await _jobs_for_page(
        session, new_job.user_id, new_job.household_id, url,
        ImportJob.status == ImportJobStatus.FAILED, ImportJob.failure_code == ImportFailureCode.SOURCE_BLOCKED,
    )
    now = datetime.utcnow()
    for job in blocked:
        new_job.parent_recipe_id = job.parent_recipe_id or new_job.parent_recipe_id
        # The new request wins, but keeps flags such as `replaces_recipe_id` and `requested_by_user`.
        new_job.input = {**without_capture_fields(job.input), **new_job.input}
        job.dismissed_at = now
        job.input = {}
        job.updated_at = now
        await _event_for_job(session, job, "import_job.dismissed")
