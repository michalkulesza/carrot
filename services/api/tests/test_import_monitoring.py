import json
import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest
import sentry_sdk
from fastapi import Depends, FastAPI
from sentry_sdk.transport import Transport

from api import users
from api.database import get_async_session
from api.models import ImportJobStatus
from api.services import import_worker, monitoring


class RecordingScope:
    def __init__(self, captured):
        self.captured = captured

    def set_tag(self, key, value):
        self.captured.setdefault("tags", {})[key] = value

    def set_context(self, key, value):
        self.captured[key] = value

    def set_user(self, value):
        self.captured["user"] = value

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


def _capture(monkeypatch):
    captured = {}
    monkeypatch.setattr(monitoring.sentry_sdk, "new_scope", lambda: RecordingScope(captured))
    monkeypatch.setattr(monitoring.sentry_sdk, "capture_message", lambda message, level: captured.update(message=message, level=level))
    return captured


def test_missing_critical_fields_emits_redacted_final_event(monkeypatch, production_sentry):
    captured = _capture(monkeypatch)

    monitoring.report_missing_critical_fields(
        input_kind="url",
        source_kind="social",
        issue_codes=["MISSING_INSTRUCTIONS", "MISSING_INSTRUCTIONS"],
        source_url="https://user:password@example.com/private/path?token=secret#part",
        final_outcome="incomplete",
        failure_stage="complete",
        renderer_status="raw_fallback",
        fallback_status="complete",
    )

    assert captured["level"] == "warning"
    assert captured["tags"] == {
        "event_type": "recipe_import_missing_critical_fields",
        "input_kind": "url",
        "issue_code": "MISSING_INSTRUCTIONS",
        "source_kind": "social",
    }
    assert captured["recipe_import"] == {
        "issue_codes": ["MISSING_INSTRUCTIONS"],
        "input_kind": "url",
        "source_kind": "social",
        "source_origin": "https://example.com",
        "source_url": "https://example.com/private/path",
        "final_outcome": "incomplete",
        "failure_stage": "complete",
        "renderer_status": "raw_fallback",
        "fallback_status": "complete",
    }
    assert "secret" not in str(captured)


def test_complete_and_no_recipe_content_do_not_emit_missing_field_event(monkeypatch, production_sentry):
    captured = _capture(monkeypatch)

    monitoring.report_missing_critical_fields(
        input_kind="text", issue_codes=[], source_url=None, final_outcome="complete"
    )
    monitoring.report_missing_critical_fields(
        input_kind="text", issue_codes=[], source_url=None, final_outcome="no_recipe_content"
    )

    assert captured == {}


def test_unrecognized_diagnostic_values_are_dropped(monkeypatch, production_sentry):
    captured = _capture(monkeypatch)

    monitoring.report_missing_critical_fields(
        input_kind="image",
        issue_codes=["MISSING_INGREDIENTS"],
        final_outcome="complete",
        failure_stage="stage with private prompt",
        renderer_status="exception with secret",
        fallback_status="caption: private text",
    )

    context = captured["recipe_import"]
    assert context["failure_stage"] == "stage with private prompt"
    assert context["renderer_status"] is None
    assert context["fallback_status"] is None


def test_unsupported_language_failure_has_stable_redacted_context(monkeypatch, production_sentry):
    captured = _capture(monkeypatch)

    monitoring.report_recipe_import_failure(
        input_kind="url",
        source_kind="social",
        source_url="https://example.com/video?id=private",
        reason="unsupported_language",
        failure_stage="language",
    )

    assert captured["tags"] == {"operation": "recipe_import", "input_kind": "url", "reason": "unsupported_language"}
    assert captured["recipe_import"] == {
        "source_origin": "https://example.com",
        "input_size": None,
        "reason": "unsupported_language",
        "failure_stage": "language",
        "source_kind": "social",
        "trace": [],
        "retry_count": None,
        "source_url": "https://example.com/video",
        "diagnostic_error": None,
    }


@pytest.mark.parametrize(("reason", "level"), [("no_recipe_content", "warning"), ("source_fetch_failed", "error")])
def test_failure_level_depends_on_reason(monkeypatch, production_sentry, reason, level):
    captured = _capture(monkeypatch)

    monitoring.report_recipe_import_failure(input_kind="html", reason=reason)

    assert captured["level"] == level


def test_url_failure_context_has_path_but_no_query_or_fragment():
    context = monitoring.build_import_failure_context(
        input_kind="html", reason="no_recipe_content", failure_stage="fetch",
        source_url="https://user:pw@example.com:8443/recipes/soup?utm=secret#frag",
        summary={"trace": ["fetch:html_fetched"]}, retry_count=2, diagnostic_error="no_recipe_content",
    )

    assert context["source_url"] == "https://example.com:8443/recipes/soup"
    assert context["source_origin"] == "https://example.com:8443"
    assert context["trace"] == ["fetch:html_fetched"]
    assert context["retry_count"] == 2
    assert "secret" not in str(context) and "pw" not in str(context)


@pytest.mark.parametrize("kind", ["text", "image"])
def test_non_url_failure_context_has_no_url(kind):
    context = monitoring.build_import_failure_context(input_kind=kind, reason="invalid_input", source_url=None)

    assert context["source_url"] is None
    assert context["source_origin"] is None


def test_trace_names_are_capped():
    context = monitoring.build_import_failure_context(
        input_kind="html", reason="x", summary={"trace": [f"stage:event_{i}" for i in range(80)]},
    )

    assert len(context["trace"]) == 30
    assert context["trace"][0] == "stage:event_0"


def test_failure_report_tags_job_and_opaque_user(monkeypatch, production_sentry):
    captured = _capture(monkeypatch)
    job_id, user_id = uuid.uuid4(), uuid.uuid4()

    monitoring.report_recipe_import_failure(
        input_kind="text", reason="invalid_input", job_id=job_id, job_kind="text", user_id=user_id,
    )

    assert captured["tags"]["job_id"] == str(job_id)
    assert captured["tags"]["job_kind"] == "text"
    assert captured["user"] == {"id": str(user_id)}


class _RecordingTransport(Transport):
    def __init__(self):
        super().__init__()
        self.events = []

    def capture_envelope(self, envelope):
        for item in envelope.items:
            if item.type == "event":
                self.events.append(item.payload.json)


def test_job_scopes_do_not_share_breadcrumbs_tags_user_or_trace(production_sentry):
    transport = _RecordingTransport()
    client = sentry_sdk.Client(dsn="https://public@example.com/1", transport=transport, default_integrations=False)
    first_job, second_job = uuid.uuid4(), uuid.uuid4()
    with sentry_sdk.isolation_scope() as outer:
        outer.set_client(client)
        outer.set_transaction_name("embeddings gemini-embedding-2")

        with monitoring.job_sentry_scope("recipe_import", job_id=first_job, job_kind="url", user_id=uuid.uuid4()):
            sentry_sdk.add_breadcrumb(message="first-job-crumb")
            sentry_sdk.set_tag("leak", "yes")
            sentry_sdk.capture_message("first")

        with monitoring.job_sentry_scope("recipe_import", job_id=second_job, job_kind="text"):
            sentry_sdk.capture_message("second")
    client.close()

    first, second = transport.events
    assert first["transaction"] == second["transaction"] == "recipe_import"
    assert first["tags"]["job_id"] == str(first_job)
    assert first["breadcrumbs"]["values"][-1]["message"] == "first-job-crumb"
    assert second["tags"] == {"job_id": str(second_job), "job_kind": "text"}
    assert not second.get("breadcrumbs", {}).get("values")
    assert "user" not in second
    assert first["contexts"]["trace"]["trace_id"] != second["contexts"]["trace"]["trace_id"]


def _recording_client():
    transport = _RecordingTransport()
    return transport, sentry_sdk.Client(dsn="https://public@example.com/1", transport=transport, default_integrations=False)


@pytest.mark.asyncio
async def test_api_request_events_identify_the_user_by_id_only():
    user = SimpleNamespace(id=uuid.uuid4(), email="someone@example.com")
    app = FastAPI()

    @app.get("/boom")
    async def boom(_user=Depends(users.current_active_user)):
        sentry_sdk.capture_message("boom")

    app.dependency_overrides[users._current_active_user] = lambda: user
    app.dependency_overrides[get_async_session] = lambda: None
    transport, client = _recording_client()
    with sentry_sdk.isolation_scope() as scope:
        scope.set_client(client)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as http:
            assert (await http.get("/boom")).status_code == 200
    client.close()

    (event,) = transport.events
    assert event["user"] == {"id": str(user.id)}
    assert user.email not in json.dumps(event)


@pytest.mark.asyncio
async def test_worker_job_events_identify_the_user_by_id_only(monkeypatch, production_sentry):
    job = SimpleNamespace(id=uuid.uuid4(), user_id=uuid.uuid4(), kind="url", status=ImportJobStatus.RUNNING)
    # scalar() answers any lookup with an email, so a reintroduced email query would show up in the event.
    session = SimpleNamespace(get=AsyncMock(return_value=job), scalar=AsyncMock(return_value="someone@example.com"))

    @asynccontextmanager
    async def session_maker():
        yield session

    async def fail_and_report(*_args):
        sentry_sdk.capture_message("ambient")
        monitoring.report_recipe_import_failure(
            input_kind="url", reason="extraction_failed", job_id=job.id, job_kind=job.kind, user_id=job.user_id,
        )

    monkeypatch.setattr(import_worker, "async_session_maker", session_maker)
    monkeypatch.setattr(import_worker, "_is_member", AsyncMock(side_effect=RuntimeError("stop here")))
    monkeypatch.setattr(import_worker, "_fail_or_retry", fail_and_report)
    transport, client = _recording_client()
    with sentry_sdk.isolation_scope() as scope:
        scope.set_client(client)
        await import_worker._process_job(job.id)
    client.close()

    assert len(transport.events) == 2
    for event in transport.events:
        assert event["user"] == {"id": str(job.user_id)}
        assert event["tags"]["job_id"] == str(job.id)
        assert event["tags"]["job_kind"] == "url"
        assert "someone@example.com" not in json.dumps(event)
