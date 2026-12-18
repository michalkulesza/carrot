"""Free-text redaction: values that libraries copy into messages must not reach Sentry.

Everything runs through the real monitoring.init_sentry(), so before_send, before_send_log and the
silenced loggers are the production ones. Secrets are generated at run time: events include source
lines of this file, so a literal secret here could reach the event through a stack frame.
"""

import asyncio
import json
import logging
import time
import uuid
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
import sentry_sdk
from asyncpg.exceptions import UniqueViolationError
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError

from api import database
from api.routes.signup.common import _encode_signup_token
from api.services import email, monitoring, sentry_redaction
from sentry_recording import app, client, sentry_events, sentry_transport  # noqa: F401  (fixtures)

CONSTRAINT_MESSAGE = 'duplicate key value violates unique constraint "ix_users_email"'
REMOVED = "[removed]"


def has_constraint_message(value):
    """Looked up in text, not json.dumps output, where the quotes would be escaped."""
    return CONSTRAINT_MESSAGE in exception_values_text(value) if isinstance(value, dict) else CONSTRAINT_MESSAGE in value


def exception_values_text(exception):
    """The messages of an event's exceptions, without stack frames (whose source lines come from this file)."""
    return "\n".join(str(item["value"]) for item in exception["values"])


def fresh(prefix, domain="example.com"):
    return f"{prefix}-{uuid.uuid4().hex[:10]}@{domain}"


def local_part(address):
    return address.split("@")[0]


def unique_violation(detail):
    """A SQLAlchemy IntegrityError raised from a genuine asyncpg UniqueViolationError."""
    orig = UniqueViolationError.new({"M": CONSTRAINT_MESSAGE, "D": detail, "C": "23505", "S": "ERROR"})
    try:
        try:
            raise orig
        except UniqueViolationError as cause:
            raise IntegrityError("INSERT INTO users (email) VALUES ($1)", ("param",), cause) from cause
    except IntegrityError as error:
        return error


def whole(value):
    return json.dumps(value)


def flush_logs(transport):
    sentry_sdk.flush()
    return transport.logs


def only_event(events):
    assert len(events) == 1, f"expected one event, got {len(events)}"
    return events[0]


def assert_leak_free(value, secret):
    text = whole(value)
    assert secret not in text and local_part(secret) not in text


def raising_route(app, make_error):
    @app.post("/__raise")
    async def raise_error():
        raise make_error()


def crash_session(app, error):
    """Replaces the DB session with one whose queries raise `error`; also sets a tag and user on the scope."""
    session = AsyncMock()
    session.execute.side_effect = error
    user_id = str(uuid.uuid4())

    async def failing_session():
        sentry_sdk.set_tag("household_id", "household-tag")
        sentry_sdk.set_user({"id": user_id})
        yield session

    app.dependency_overrides[database.get_async_session] = failing_session
    return user_id


# ── 1. Postgres detail text ───────────────────────────────────────────────────

DETAIL_FORMATS = {
    "key detail": "Key (email)=({email}) already exists.",
    "failing row": "Failing row contains ({email}, hashed-secret-row, null).",
    "newline in value": "Key (email)=(line-one\n{email}) already exists.",
}


@pytest.mark.parametrize("detail_format", DETAIL_FORMATS.values(), ids=DETAIL_FORMATS)
def test_unique_violation_in_complete_signup_hides_the_email_and_keeps_diagnostics(
    app, client, sentry_events, detail_format,
):
    address = fresh("dupe")
    user_id = crash_session(app, unique_violation(detail_format.format(email=address)))

    response = client.post(
        "/api/auth/complete-signup",
        json={"token": _encode_signup_token(address), "password": fresh("pw"), "nickname": fresh("nick")},
    )

    assert response.status_code == 500
    event = only_event(sentry_events)
    assert_leak_free(event, address)
    values = event["exception"]["values"]
    assert {"UniqueViolationError", "IntegrityError"} <= {value["type"] for value in values}
    assert all(value["stacktrace"]["frames"] for value in values)
    assert has_constraint_message({"values": values})
    assert event["user"]["id"] == user_id
    assert event["tags"]["household_id"] == "household-tag"
    assert set(event["request"]["data"]) == {"token", "password", "nickname"}


def test_text_after_the_detail_is_kept(app, client, sentry_events):
    address = fresh("hint")
    raising_route(
        app,
        lambda: RuntimeError(
            f"{CONSTRAINT_MESSAGE}\nDETAIL:  Key (email)=({address}) already exists.\n"
            "HINT: keep-this-hint\n[SQL: INSERT INTO users DEFAULT VALUES]"
        ),
    )

    client.post("/__raise", json={"a": 1})

    event = only_event(sentry_events)
    assert_leak_free(event, address)
    text = event["exception"]["values"][-1]["value"]
    assert "HINT: keep-this-hint" in text and "[SQL: INSERT INTO users DEFAULT VALUES]" in text


def test_unique_violation_inside_an_exception_group_is_redacted(app, client, sentry_events):
    address = fresh("group")
    raising_route(
        app, lambda: ExceptionGroup("several failures", [unique_violation(f"Key (email)=({address}) already exists.")]),
    )

    client.post("/__raise", json={"a": 1})

    event = only_event(sentry_events)
    assert_leak_free(event, address)
    assert has_constraint_message(event["exception"])


def test_unique_violation_reachable_only_through_context_is_redacted(app, client, sentry_events):
    address = fresh("context")

    def wrapped_error():
        try:
            raise unique_violation(f"Key (email)=({address}) already exists.")
        except IntegrityError:
            raise RuntimeError("cleanup failed")  # no `from`: the IntegrityError is only its __context__

    raising_route(app, wrapped_error)

    client.post("/__raise", json={"a": 1})

    event = only_event(sentry_events)
    assert_leak_free(event, address)
    assert has_constraint_message(event["exception"])


# ── 2. Pydantic validation errors ─────────────────────────────────────────────

def test_invalid_email_in_complete_signup_keeps_the_error_but_not_the_address(app, client, sentry_events):
    address = fresh("leaky", "localhost")
    session = AsyncMock()
    session.execute.return_value = Mock(scalar_one_or_none=Mock(return_value=None))

    async def mock_session():
        yield session

    app.dependency_overrides[database.get_async_session] = mock_session

    client.post("/api/auth/complete-signup", json={"token": _encode_signup_token(address)})

    event = only_event(sentry_events)
    assert_leak_free(event, address)
    text = whole(event["exception"])
    assert "email" in text and "value is not a valid email address" in text
    assert "type=value_error" in text and "input_type=str" in text


class TwoNumbers(BaseModel):
    first: int
    second: int


def test_every_input_value_of_a_multi_error_validation_error_is_removed(app, client, sentry_events):
    first, second = fresh("one"), fresh("two")
    tricky = f"{fresh('three')}, input_type=str trailing"

    def validation_error():
        try:
            TwoNumbers(first=first, second=second)
        except Exception as error:
            return error

    def tricky_validation_error():
        try:
            TwoNumbers(first=tricky, second=1)
        except Exception as error:
            return error

    raising_route(app, validation_error)
    client.post("/__raise", json={"a": 1})
    event = only_event(sentry_events)
    assert_leak_free(event, first)
    assert_leak_free(event, second)
    assert exception_values_text(event["exception"]).count("input_type=str") == 2

    sentry_events.clear()
    app.router.routes = [route for route in app.router.routes if getattr(route, "path", "") != "/__raise"]
    raising_route(app, tricky_validation_error)
    client.post("/__raise", json={"a": 1})
    event = only_event(sentry_events)
    assert_leak_free(event, tricky)
    assert "input_type=str" in exception_values_text(event["exception"])


def test_response_validation_error_hides_the_offending_value(sentry_events, sentry_transport):
    secret = fresh("response")
    app = FastAPI()

    class Out(BaseModel):
        number: int

    @app.get("/__response", response_model=Out)
    async def bad_response():
        return {"number": secret}

    TestClient(app, raise_server_exceptions=False).get("/__response")

    event = only_event(sentry_events)
    assert_leak_free(event, secret)
    assert "ResponseValidationError" in whole(event["exception"])


def test_huge_messages_are_redacted_quickly():
    secret = fresh("huge")
    text = f"DETAIL:  Key (email)=({secret}) already exists." + "Key (" * 20_000 + "input_value=" * 8_000

    started = time.perf_counter()
    redacted = sentry_redaction.redact_text(text)

    assert time.perf_counter() - started < 1
    assert_leak_free(redacted, secret)


# ── 3. Request bodies the scrubber cannot walk ────────────────────────────────

@pytest.mark.parametrize("body", ["list", "string", "number"])
def test_non_object_json_body_is_dropped_but_the_event_is_sent(client, sentry_events, body):
    secret = fresh("body")
    payload = {"list": [secret, {"nested": secret}], "string": secret, "number": 12345}[body]

    client.post("/__boom", content=json.dumps(payload), headers={"content-type": "application/json"})

    event = only_event(sentry_events)
    assert "data" not in event["request"]
    assert_leak_free(event, secret)
    assert "RuntimeError" in whole(event["exception"])


def test_object_body_is_kept_with_sensitive_keys_masked(client, sentry_events):
    client.post("/__boom", json={"title": "Visible", "password": fresh("pw")})

    event = only_event(sentry_events)
    assert event["request"]["data"] == {"title": "Visible", "password": "[Filtered]"}


@pytest.mark.parametrize(
    "content_type, body_factory",
    [("text/plain", lambda secret: f"password={secret}"), ("application/json", lambda secret: json.dumps({"blob": secret * 4000}))],
    ids=["plain text", "oversized"],
)
def test_plain_text_and_oversized_bodies_never_carry_their_text(client, sentry_events, content_type, body_factory):
    secret = fresh("raw")

    client.post("/__boom", content=body_factory(secret), headers={"content-type": content_type})

    event = only_event(sentry_events)
    assert_leak_free(event, secret)
    assert event["request"].get("data") in (None, "") or isinstance(event["request"]["data"], dict)


# ── 4. Logging the same errors ────────────────────────────────────────────────

LOG_CALLS = {
    "exception": lambda log, error: log.exception("save failed"),
    "error with %s": lambda log, error: log.error("save failed: %s", error),
    "error with %r": lambda log, error: log.error("save failed: %r", error),
}


@pytest.mark.parametrize("log_call", LOG_CALLS.values(), ids=LOG_CALLS)
def test_logged_unique_violation_is_redacted_in_events_and_sentry_logs(sentry_events, sentry_transport, log_call):
    address = fresh("logged")
    error = unique_violation(f"Key (email)=({address}) already exists.")
    log = logging.getLogger("api.test_redaction")

    try:
        raise error
    except IntegrityError:
        log_call(log, error)

    logs = flush_logs(sentry_transport)
    event = only_event(sentry_events)
    assert_leak_free(event, address)
    assert_leak_free(logs, address)
    assert logs and logs[0]["body"].startswith("save failed")


def test_logged_error_is_redacted_in_breadcrumbs_of_a_later_event(sentry_events):
    address = fresh("crumb")
    error = unique_violation(f"Key (email)=({address}) already exists.")

    with sentry_sdk.isolation_scope():
        logging.getLogger("api.test_redaction").warning("save failed: %s", error)
        sentry_sdk.capture_message("later")

    event = only_event(sentry_events)
    crumbs = event["breadcrumbs"]["values"]
    assert any(CONSTRAINT_MESSAGE in crumb["message"] for crumb in crumbs)
    assert_leak_free(event, address)


# ── 5. A redaction failure must still send a safe event ───────────────────────

def break_with_event_processor(scope, monkeypatch):
    scope.add_event_processor(lambda event, hint: {**event, "request": ["not", "a", "dict"]})


def break_with_redact(scope, monkeypatch):
    def failing_redact(*_args):
        raise ValueError("redaction bug")

    monkeypatch.setattr(sentry_redaction, "_redact", failing_redact)


@pytest.mark.parametrize("break_it", [break_with_event_processor, break_with_redact])
def test_failing_before_send_still_sends_a_reduced_event(sentry_events, sentry_transport, monkeypatch, break_it):
    secret = fresh("reduced")
    user_id = str(uuid.uuid4())
    with sentry_sdk.isolation_scope() as scope:
        break_it(scope, monkeypatch)
        scope.set_user({"id": user_id})
        scope.set_tag("household_id", "household-tag")
        scope.set_extra("note", secret)
        sentry_sdk.add_breadcrumb(message=secret)
        try:
            raise unique_violation(f"Key (email)=({secret}) already exists.")
        except IntegrityError as error:
            sentry_sdk.capture_exception(error)

    flush_logs(sentry_transport)
    event = only_event(sentry_events)
    assert_leak_free(event, secret)
    assert event["exception"]["values"][0]["type"] == "IntegrityError"
    assert event["tags"] == {"household_id": "household-tag"}
    assert event["user"] == {"id": user_id}
    assert not {"request", "breadcrumbs", "extra", "message"} & set(event)


def test_failing_before_send_log_still_sends_a_log_without_text(sentry_events, sentry_transport, monkeypatch):
    secret = fresh("logfail")
    monkeypatch.setattr(sentry_redaction, "_redact", Mock(side_effect=ValueError("redaction bug")))
    logger = logging.getLogger("api.test_redaction")
    logger.setLevel(logging.INFO)

    logger.info("sent to %s", secret)
    logger.setLevel(logging.NOTSET)

    logs = flush_logs(sentry_transport)
    assert len(logs) == 1
    assert logs[0]["body"] == REMOVED
    assert_leak_free(logs, secret)
    assert not [key for key in logs[0]["attributes"] if key.startswith("sentry.message")]


# ── 6. Loggers that stay out of Sentry ────────────────────────────────────────

@pytest.fixture
def received():
    """Records seen by ordinary logging handlers on each silenced logger (and one for the control loggers)."""
    records, handlers, levels = [], [], {}

    def attach(name):
        logger = logging.getLogger(name)
        handler = logging.Handler()
        handler.emit = records.append
        levels[name] = logger.level
        logger.setLevel(logging.INFO)
        logger.addHandler(handler)
        handlers.append((logger, handler))

    for name in (*monitoring.SENTRY_SILENCED_LOGGERS, "api.other", "api.services.email"):
        attach(name)
    yield records
    for logger, handler in handlers:
        logger.removeHandler(handler)
        logger.setLevel(levels[logger.name])


def sentry_saw(sentry_events, sentry_transport, secret):
    """Everything Sentry would hold: logs, events, and the breadcrumbs of a later event."""
    sentry_sdk.capture_message("later")
    sentry_sdk.flush()
    return secret in whole([sentry_transport.logs, sentry_events])


def test_uvicorn_access_log_is_not_sent_but_still_logged(sentry_events, sentry_transport, received):
    secret = fresh("access")
    logging.getLogger("uvicorn.access").error('203.0.113.9 - "GET /x?token=%s HTTP/1.1" 200', secret)

    assert not sentry_saw(sentry_events, sentry_transport, secret)
    assert any(secret in record.getMessage() for record in received)


def test_httpx_logs_and_breadcrumbs_are_not_sent_but_still_logged(sentry_events, sentry_transport, received):
    secret = fresh("httpx")

    async def fetch():
        async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))) as http:
            await http.get(f"https://example.test/path?token={secret}")

    asyncio.run(fetch())
    logging.getLogger("httpx").error("failed https://example.test/?token=%s", secret)

    assert not sentry_saw(sentry_events, sentry_transport, secret)
    assert sum(secret in record.getMessage() for record in received) == 2


def test_console_email_fallback_is_not_sent_but_still_logged(sentry_events, sentry_transport, received, monkeypatch):
    code = f"{uuid.uuid4().int % 10**6:06d}"
    recipient = fresh("recipient")
    monkeypatch.setattr(email.settings, "resend_api_key", "")
    monkeypatch.setattr(email.settings, "sentry_environment", "development")  # the fallback is dev/test only

    asyncio.run(email.send_verification_code(recipient, code, "en"))

    assert not sentry_saw(sentry_events, sentry_transport, recipient)
    assert code not in whole([sentry_transport.logs, sentry_events])
    assert any(recipient in record.getMessage() and code in record.getMessage() for record in received)


def test_other_app_logs_still_reach_sentry_logs_and_breadcrumbs(sentry_events, sentry_transport, received):
    info_text, warning_text = fresh("info"), fresh("warn")

    with sentry_sdk.isolation_scope():
        logging.getLogger("api.other").info("info record %s", info_text)
        logging.getLogger("api.services.email").warning("email warning %s", warning_text)
        sentry_sdk.capture_message("later")

    logs = flush_logs(sentry_transport)
    crumbs = whole(only_event(sentry_events)["breadcrumbs"])
    assert info_text in whole(logs) and warning_text in whole(logs)
    assert info_text in crumbs and warning_text in crumbs
