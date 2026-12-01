from contextlib import asynccontextmanager
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api.models import ImportJob, ImportJobKind, ImportJobStatus, ImportProgressStep
from api.routes import imports as imports_route
from api.services import import_worker


def _job(**overrides) -> ImportJob:
    values = dict(
        id=uuid4(), kind=ImportJobKind.URL, status=ImportJobStatus.RUNNING, failure_code=None,
        input={"url": "https://recipes.example/x"}, user_id=uuid4(), household_id=uuid4(),
        retry_count=0, progress_step=None, created_at=datetime.utcnow(), updated_at=datetime.utcnow(),
    )
    values.update(overrides)
    return ImportJob(**values)


def _session_maker(session):
    @asynccontextmanager
    async def maker():
        yield session

    return maker


@pytest.mark.parametrize("kind,step,index,count", [
    (ImportJobKind.URL, "fetching", 1, 4),
    (ImportJobKind.URL, "saving", 4, 4),
    (ImportJobKind.IMAGE, "reading", 1, 4),
    (ImportJobKind.IMAGE, "enriching", 3, 4),
    (ImportJobKind.TEXT, "extracting", 1, 3),
    (ImportJobKind.TEXT, "saving", 3, 3),
])
def test_job_out_reports_step_position_for_running_job(kind, step, index, count) -> None:
    out = imports_route._job_out(_job(kind=kind, progress_step=step), None)

    assert (out.progress_step, out.progress_step_index, out.progress_step_count) == (step, index, count)


@pytest.mark.parametrize("kind,count", [(ImportJobKind.URL, 5), (ImportJobKind.IMAGE, 5), (ImportJobKind.TEXT, 4)])
def test_job_out_appends_linking_for_awaiting_children(kind, count) -> None:
    job = _job(kind=kind, status=ImportJobStatus.AWAITING_CHILDREN, progress_step=ImportProgressStep.LINKING)

    out = imports_route._job_out(job, None)

    assert (out.status, out.progress_step, out.progress_step_index, out.progress_step_count) == ("running", "linking", count, count)


@pytest.mark.parametrize("status", [ImportJobStatus.PENDING, ImportJobStatus.SUCCEEDED, ImportJobStatus.FAILED, ImportJobStatus.CANCELLED])
def test_job_out_hides_progress_when_not_running(status) -> None:
    out = imports_route._job_out(_job(status=status, progress_step="extracting"), None)

    assert (out.progress_step, out.progress_step_index, out.progress_step_count) == (None, None, None)


def test_job_out_ignores_step_outside_the_kinds_sequence() -> None:
    out = imports_route._job_out(_job(kind=ImportJobKind.TEXT, progress_step="fetching"), None)
    unlinked = imports_route._job_out(_job(progress_step="linking"), None)

    assert out.progress_step is None
    assert unlinked.progress_step is None


@pytest.mark.asyncio
@pytest.mark.parametrize("kind,first", [(ImportJobKind.URL, "fetching"), (ImportJobKind.IMAGE, "reading"), (ImportJobKind.TEXT, "extracting")])
async def test_claim_sets_first_step_of_kind(monkeypatch, kind, first) -> None:
    job = _job(kind=kind, status=ImportJobStatus.PENDING)
    session = SimpleNamespace(scalar=AsyncMock(return_value=job), commit=AsyncMock())
    monkeypatch.setattr(import_worker, "async_session_maker", _session_maker(session))
    monkeypatch.setattr(import_worker, "_event_for_job", AsyncMock())

    assert await import_worker._claim_job() == job.id

    assert job.status == ImportJobStatus.RUNNING
    assert job.progress_step == first


@pytest.mark.asyncio
async def test_retry_clears_progress_step(monkeypatch) -> None:
    job = _job(progress_step="enriching", retry_count=0)
    session = SimpleNamespace(scalar=AsyncMock(return_value=job), commit=AsyncMock())
    monkeypatch.setattr(import_worker, "async_session_maker", _session_maker(session))
    monkeypatch.setattr(import_worker, "_event_for_job", AsyncMock())

    await import_worker._fail_or_retry(job.id, import_worker.ImportPipelineFailure("model_timeout", "enrichment"))

    assert job.status == ImportJobStatus.PENDING
    assert job.progress_step is None


@pytest.mark.asyncio
async def test_set_progress_step_updates_running_job_and_emits_event(monkeypatch) -> None:
    job = _job(progress_step="fetching")
    session = SimpleNamespace(scalar=AsyncMock(return_value=job), commit=AsyncMock())
    event = AsyncMock()
    monkeypatch.setattr(import_worker, "async_session_maker", _session_maker(session))
    monkeypatch.setattr(import_worker, "_event_for_job", event)

    await import_worker._set_progress_step(job.id, ImportProgressStep.EXTRACTING)

    assert job.progress_step == "extracting"
    event.assert_awaited_once()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_set_progress_step_skips_non_running_job_and_swallows_errors(monkeypatch) -> None:
    cancelled = _job(status=ImportJobStatus.CANCELLED, progress_step=None)
    session = SimpleNamespace(scalar=AsyncMock(return_value=cancelled), commit=AsyncMock())
    monkeypatch.setattr(import_worker, "async_session_maker", _session_maker(session))
    monkeypatch.setattr(import_worker, "_event_for_job", AsyncMock())

    await import_worker._set_progress_step(cancelled.id, ImportProgressStep.SAVING)

    assert cancelled.progress_step is None
    session.commit.assert_not_awaited()

    session.scalar = AsyncMock(side_effect=RuntimeError("db down"))
    await import_worker._set_progress_step(cancelled.id, ImportProgressStep.SAVING)
