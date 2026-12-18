"""Creating an import together with the page the user shared from their browser."""

from contextlib import asynccontextmanager
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi import HTTPException, Response
from sentry_sdk.scrubber import EventScrubber
from sqlalchemy.dialects import postgresql

from api.models import ImportFailureCode, ImportJob, ImportJobCreate, ImportJobKind, ImportJobStatus
from api.routes.imports import enqueue_job
from api.services import captured_pages, import_worker, monitoring

URL = "https://recipes.example/pasta"
HTML = "<html><body>SECRET-PAGE</body></html>"


def _failed_job(url=URL, **overrides) -> ImportJob:
    values = dict(
        id=uuid4(), kind=ImportJobKind.URL, status=ImportJobStatus.FAILED, failure_code=ImportFailureCode.SOURCE_BLOCKED,
        input={"url": url}, dismissed_at=None, user_id=uuid4(), household_id=uuid4(), idempotency_key=uuid4(),
        retry_count=0, created_at=datetime.utcnow(), updated_at=datetime.utcnow(),
    )
    values.update(overrides)
    return ImportJob(**values)


class FakeSession:
    """Answers the row lookup with `stored`, filtered by status only; the SQL itself is checked separately."""

    def __init__(self, stored):
        self.stored = stored
        self.added = []
        self.statements = []

    async def scalar(self, statement):
        if "count(" in str(statement):
            return 0
        key = statement.compile().params.get("idempotency_key_1")
        return next((job for job in self.added if job.idempotency_key == key), None)

    def _matching(self, statement):
        sql = str(statement)
        wants_failed = "failure_code =" in sql
        return [
            job for job in self.stored + self.added
            if (job.status == ImportJobStatus.FAILED) == wants_failed
            and job.dismissed_at is None and (wants_failed or "captured_html" in job.input)
        ]

    async def execute(self, statement, _params=None):
        self.statements.append(statement)
        if "pg_advisory" in str(statement):
            return None
        return SimpleNamespace(all=lambda: [(job.id, job.input.get("url")) for job in self._matching(statement)])

    async def scalars(self, statement):
        ids = next(value for value in statement.compile().params.values() if isinstance(value, list) and value and not isinstance(value[0], str))
        return SimpleNamespace(all=lambda: [job for job in self._matching(statement) if job.id in ids])

    def add(self, job):
        job.id = job.id or uuid4()
        job.retry_count = 0
        job.created_at = job.updated_at = datetime.utcnow()
        self.added.append(job)

    async def flush(self):
        pass

    async def commit(self):
        pass


@pytest.fixture
def enqueue(monkeypatch):
    events = []

    async def record(_session, job, event_type):
        events.append((event_type, job.id))

    monkeypatch.setattr(enqueue_job, "_event_for_job", record)
    monkeypatch.setattr(captured_pages, "_event_for_job", record)
    monkeypatch.setattr(enqueue_job, "_creator_name", AsyncMock(return_value="Ann"))
    monkeypatch.setattr(enqueue_job.ai_consent, "user_allows_ai", AsyncMock(return_value=True))
    user = SimpleNamespace(id=uuid4(), nickname="Ann")

    def build(*stored):
        session = FakeSession(list(stored))

        async def call(url=URL, page=None, key=None, kind="url", extra=None):
            body = ImportJobCreate(
                kind=kind, input={"url": url, "text": "soup", **(extra or {})}, idempotency_key=key or uuid4(), captured_page=page,
            )
            response = Response()
            out = await enqueue_job.enqueue_import_job(body, response, user, session, uuid4(), None)
            return out, response.status_code

        call.session, call.events = session, events
        return call

    return build


def _page(html=HTML, final_url=URL) -> dict:
    return {"html": html, "final_url": final_url}


async def _status(coro) -> int:
    with pytest.raises(HTTPException) as error:
        await coro
    return error.value.status_code


@pytest.mark.asyncio
async def test_link_only_request_is_unchanged(enqueue) -> None:
    call = enqueue(_failed_job())

    await call()

    assert call.session.added[0].input == {"url": URL, "text": "soup"}
    assert call.session.statements == []
    assert call.session.stored[0].dismissed_at is None


@pytest.mark.asyncio
async def test_page_is_stored_for_the_worker_but_never_returned(enqueue) -> None:
    call = enqueue()

    out, _ = await call(page=_page())

    job = call.session.added[0]
    assert job.input["captured_html"] == HTML and job.input["captured_final_url"] == URL
    assert job.input["device_capture_used"] is True
    assert "SECRET-PAGE" not in out.model_dump_json()


@pytest.mark.asyncio
@pytest.mark.parametrize("page,kind,expected", [
    (_page(html="   "), "url", 422),
    (_page(final_url="ftp://recipes.example/pasta"), "url", 422),
    (_page(final_url="https://evil.example/pasta"), "url", 422),
    (_page(final_url="https://[broken"), "url", 422),
    (_page(html="é" * (captured_pages.MAX_CAPTURED_HTML_BYTES // 2 + 1)), "url", 413),
    (_page(), "text", 422),
])
async def test_page_gets_the_same_checks_as_a_device_capture(enqueue, page, kind, expected) -> None:
    call = enqueue()

    assert await _status(call(page=page, kind=kind)) == expected
    assert call.session.added == []


@pytest.mark.asyncio
async def test_free_form_input_cannot_smuggle_in_a_page(enqueue) -> None:
    call = enqueue()

    await call(extra={"captured_html": HTML, "captured_final_url": "https://evil.example", "device_capture_used": True, "shared_by_user": True})

    assert call.session.added[0].input == {"url": URL, "text": "soup"}


@pytest.mark.asyncio
async def test_social_link_ignores_the_page(enqueue) -> None:
    url = "https://www.instagram.com/reel/1"
    call = enqueue()

    await call(url=url, page=_page(final_url=url))

    assert "captured_html" not in call.session.added[0].input


@pytest.mark.asyncio
async def test_shared_page_replaces_the_blocked_import(enqueue) -> None:
    parent_id = uuid4()
    blocked = _failed_job("http://www.recipes.example/pasta/?utm_source=x", parent_recipe_id=parent_id)
    blocked.input["requested_by_user"] = True
    other = _failed_job("https://recipes.example/soup")
    call = enqueue(blocked, other)

    await call(page=_page())

    job = call.session.added[0]
    assert blocked.dismissed_at is not None and blocked.input == {}
    assert other.dismissed_at is None
    assert job.parent_recipe_id == parent_id and job.input["requested_by_user"] is True
    assert job.input["url"] == URL and job.input["captured_html"] == HTML
    assert call.events == [("import_job.dismissed", blocked.id), ("import_job.created", job.id)]


@pytest.mark.asyncio
async def test_repeated_shares_return_the_running_import(enqueue) -> None:
    call = enqueue()
    key = uuid4()

    first, _ = await call(page=_page(), key=key)
    replay, replay_status = await call(page=_page(), key=key)
    again, again_status = await call(page=_page(), key=uuid4())

    assert first.id == replay.id == again.id
    assert (replay_status, again_status) == (200, 200)
    assert len(call.session.added) == 1


@pytest.mark.asyncio
async def test_lookup_is_limited_to_the_same_user_household_and_blocked_failures() -> None:
    session = FakeSession([])
    job = _failed_job()

    await captured_pages.replace_blocked_jobs(session, job, URL)

    sql = str(session.statements[0].compile(dialect=postgresql.dialect()))
    params = session.statements[0].compile(dialect=postgresql.dialect()).params.values()
    for column in ("user_id", "household_id", "status", "failure_code"):
        assert f"import_jobs.{column} = " in sql
    assert "dismissed_at IS NULL" in sql
    assert {job.user_id, job.household_id, ImportFailureCode.SOURCE_BLOCKED} <= set(params)


@pytest.mark.asyncio
@pytest.mark.parametrize("job_input,expected", [
    ({"url": URL, "captured_html": HTML, "shared_by_user": True}, ImportFailureCode.NO_RECIPE_CONTENT),
    # The app's own capture is not a share, so the person can still be asked for one.
    ({"url": URL, "captured_html": HTML, "device_capture_used": True}, ImportFailureCode.SOURCE_BLOCKED),
    # A retry after a failed share fetches the site again, so "blocked" is the honest answer once more.
    ({"url": URL, "device_capture_used": True}, ImportFailureCode.SOURCE_BLOCKED),
])
async def test_blocked_shared_page_does_not_ask_for_another_share(monkeypatch, job_input, expected) -> None:
    job = _failed_job(status=ImportJobStatus.RUNNING, failure_code=None, input=job_input, parent_recipe_id=uuid4())
    session = SimpleNamespace(scalar=AsyncMock(return_value=job), commit=AsyncMock())

    @asynccontextmanager
    async def maker():
        yield session

    mark = AsyncMock()
    monkeypatch.setattr(import_worker, "async_session_maker", maker)
    monkeypatch.setattr(import_worker, "_event_for_job", AsyncMock())
    monkeypatch.setattr(import_worker, "finalize_parent_of_child", AsyncMock())
    monkeypatch.setattr(import_worker, "mark_link_external", mark)
    monkeypatch.setattr(import_worker, "report_recipe_import_failure", lambda **_: None)

    await import_worker._fail_or_retry(job.id, import_worker.ImportPipelineFailure("source_blocked", "input"))

    assert job.status == ImportJobStatus.FAILED and job.failure_code == expected
    assert not {"captured_html", "shared_by_user"} & job.input.keys()
    mark.assert_not_awaited()


def test_shared_page_is_masked_in_sentry_request_data() -> None:
    event = {"request": {"data": {"input": {"url": URL}, "captured_page": _page()}}}
    EventScrubber(denylist=[*monitoring.SENTRY_DENYLIST], recursive=True).scrub_event(event)

    assert "SECRET-PAGE" not in str(event)
