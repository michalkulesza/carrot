"""Sentry events keep request bodies but never carry credentials, codes, tokens or emails.

Each test runs the real monitoring.init_sentry() (so the production scrubber config is what is
tested) against a recording transport, then drives real routes with failures nobody handles.
"""

import json
import re
import typing
import uuid
from unittest.mock import AsyncMock, MagicMock, Mock

import pytest
import sentry_sdk
from fastapi import FastAPI
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient
from fastapi_users.password import PasswordHelper
from pydantic import BaseModel
from sentry_sdk.transport import Transport
from sqlalchemy import event as sa_event
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

import api.main
from api import database, users
from api.routes.signup.common import _encode_signup_token
from api.services import monitoring
from sentry_recording import app, client, sentry_events, sentry_transport  # noqa: F401  (fixtures)


@pytest.fixture
def failing_db(app):
    """A session whose every query fails inside SQLAlchemy, so the DBAPIError text is the real one."""
    dbapi_connection = MagicMock()
    dbapi_connection._connection.is_closed.return_value = False
    engine = create_async_engine(
        "postgresql+asyncpg://x:x@127.0.0.1:1/x",
        hide_parameters=database.engine.sync_engine.hide_parameters,
    )
    sync_engine = engine.sync_engine
    sync_engine.dialect.initialize = lambda connection: None
    dbapi_connection.cursor.return_value.execute.side_effect = sync_engine.dialect.dbapi.Error("boom")
    sa_event.listen(sync_engine, "do_connect", lambda dialect, conn_rec, cargs, cparams: dbapi_connection)
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def failing_session():
        async with sessions() as session:
            yield session

    app.dependency_overrides[database.get_async_session] = failing_session


PASSWORD = "Current-Pw-7731!"


@pytest.fixture
def signed_in_user(app):
    """Runs the real current_active_user on top of fastapi-users' dependency, which is replaced."""
    user = users.User(
        id=uuid.uuid4(),
        email="old.address.4417@example.com",
        hashed_password=PasswordHelper().hash(PASSWORD),
        nickname="OldNick4417",
        is_active=True,
        is_verified=True,
        is_superuser=False,
        has_password=True,
        token_version=0,
    )
    app.dependency_overrides[users._current_active_user] = lambda: user
    return user


# ── Helpers ───────────────────────────────────────────────────────────────────

def only_event(events):
    """The single captured event; its request body must be present so the checks can't pass vacuously."""
    assert len(events) == 1, f"expected one event, got {len(events)}"
    event = events[0]
    assert "data" in event["request"]
    return event


def event_text(event):
    return json.dumps(event)


def assert_absent(event, values):
    text = event_text(event)
    leaked = [value for value in values if value in text]
    assert not leaked, f"sensitive values reached Sentry: {leaked}"


def exception_text(event):
    return " ".join(str(item.get("value")) for item in event["exception"]["values"])


# ── Unhandled database errors on sensitive routes ─────────────────────────────

SIGNUP_EMAIL = "new.person.5520@example.com"
SIGNUP_TOKEN = _encode_signup_token(SIGNUP_EMAIL)
NEW_PASSWORD = "Brand-New-Pw-9084!"
LOGIN_PASSWORD = "Login-Pw-2265!"
ACCOUNT_CODE = "481516"
CURRENT_EMAIL_CODE = "234234"
NEW_EMAIL = "new.address.8812@example.com"

PUBLIC_CASES = {
    "cookie login": (
        "/api/auth/cookie/login",
        {"data": {"username": "login.person.3301@example.com", "password": LOGIN_PASSWORD}},
        ["login.person.3301@example.com", LOGIN_PASSWORD],
    ),
    "jwt login": (
        "/api/auth/jwt/login",
        {"data": {"username": "login.person.3301@example.com", "password": LOGIN_PASSWORD}},
        ["login.person.3301@example.com", LOGIN_PASSWORD],
    ),
    "complete signup": (
        "/api/auth/complete-signup",
        {"json": {"token": SIGNUP_TOKEN, "password": NEW_PASSWORD, "nickname": "FreshNick6120"}},
        [SIGNUP_TOKEN, SIGNUP_EMAIL, NEW_PASSWORD, "FreshNick6120"],
    ),
}

SIGNED_IN_CASES = {
    "change password": (
        "/api/users/me/password",
        {"new_password": NEW_PASSWORD, "current_password": PASSWORD, "code": ACCOUNT_CODE},
        [NEW_PASSWORD, PASSWORD, ACCOUNT_CODE],
    ),
    "request email change": (
        "/api/users/me/email/request",
        {"new_email": NEW_EMAIL, "current_password": PASSWORD},
        [NEW_EMAIL, PASSWORD],
    ),
    "confirm email change": (
        "/api/users/me/email/confirm",
        {"new_email": NEW_EMAIL, "code": ACCOUNT_CODE, "current_email_code": CURRENT_EMAIL_CODE},
        [NEW_EMAIL, ACCOUNT_CODE, CURRENT_EMAIL_CODE],
    ),
}


@pytest.mark.parametrize("name", PUBLIC_CASES)
def test_unauthenticated_route_database_error_keeps_secrets_out_of_event(client, sentry_events, failing_db, name):
    path, request_kwargs, secrets = PUBLIC_CASES[name]

    response = client.post(path, **request_kwargs)

    assert response.status_code == 500
    event = only_event(sentry_events)
    assert "boom" in exception_text(event) and "[SQL:" in exception_text(event)
    assert_absent(event, secrets)


@pytest.mark.parametrize("name", SIGNED_IN_CASES)
def test_signed_in_route_database_error_keeps_secrets_out_of_event(
    client, sentry_events, failing_db, signed_in_user, name,
):
    path, body, secrets = SIGNED_IN_CASES[name]

    response = client.post(path, json=body)

    assert response.status_code == 500
    event = only_event(sentry_events)
    assert "boom" in exception_text(event) and "[SQL:" in exception_text(event)
    assert event["user"]["id"] == str(signed_in_user.id)
    assert_absent(event, [*secrets, signed_in_user.email, signed_in_user.nickname, signed_in_user.hashed_password])


# ── Nested data and breadcrumbs ───────────────────────────────────────────────

def test_sensitive_keys_nested_in_request_body_are_masked(client, sentry_events):
    body = {
        "title": "Visible title",
        "profile": {"password": "nested-pw-1", "inner": [{"code": "nested-code-2"}, {"token": "nested-token-3"}]},
        "list": [{"new_email": "nested.mail.4@example.com"}],
    }

    client.post("/__boom", json=body)

    event = only_event(sentry_events)
    assert event["request"]["data"]["title"] == "Visible title"
    assert_absent(event, ["nested-pw-1", "nested-code-2", "nested-token-3", "nested.mail.4@example.com"])


def test_sensitive_keys_nested_in_breadcrumb_data_are_masked(sentry_events):
    with sentry_sdk.isolation_scope():
        sentry_sdk.add_breadcrumb(
            category="test", message="step", data={"outer": {"inner": [{"password": "crumb-pw-5"}], "keep": "visible"}},
        )
        sentry_sdk.capture_message("with breadcrumb")

    assert len(sentry_events) == 1
    crumb = sentry_events[0]["breadcrumbs"]["values"][-1]
    assert crumb["data"]["outer"]["keep"] == "visible"
    assert "crumb-pw-5" not in event_text(sentry_events[0])


# ── Bodies that must stay ─────────────────────────────────────────────────────

def test_recipe_save_error_keeps_recipe_body_and_household_tag(app, client, sentry_events, signed_in_user):
    household_id = uuid.uuid4()
    signed_in_user.active_household_id = household_id
    session = AsyncMock()
    session.add = Mock()
    session.execute.return_value = Mock(scalar_one_or_none=Mock(return_value=object()))
    session.flush.side_effect = RuntimeError("flush failed")

    async def mock_session():
        yield session

    app.dependency_overrides[database.get_async_session] = mock_session
    body = {
        "title": "Grandma's Lentil Soup",
        "components": [{"name": "Main", "yield_note": "4 bowls", "ingredients": ["2 cups red lentils"], "steps": ["Simmer until soft"]}],
    }

    response = client.post("/api/recipes", json=body)

    assert response.status_code == 500
    event = only_event(sentry_events)
    data = event["request"]["data"]
    assert data["title"] == "Grandma's Lentil Soup"
    assert data["components"][0]["ingredients"] == ["2 cups red lentils"]
    assert data["components"][0]["steps"] == ["Simmer until soft"]
    assert event["tags"]["household_id"] == str(household_id)


def test_import_failure_report_keeps_job_tags_user_and_context(sentry_events):
    job_id, user_id = uuid.uuid4(), uuid.uuid4()

    monitoring.report_recipe_import_failure(
        input_kind="url", reason="fetch_failed", job_id=job_id, job_kind="url", user_id=user_id,
    )

    event = sentry_events[0]
    assert event["tags"]["job_id"] == str(job_id)
    assert event["tags"]["job_kind"] == "url"
    assert event["user"]["id"] == str(user_id)
    assert event["contexts"]["recipe_import"]["reason"] == "fetch_failed"


def test_tags_and_contexts_are_not_touched_by_the_denylist(sentry_events):
    monitoring._emit(
        "error", "tagged", tags={"code": "tag-code-value"},
        contexts={"details": {"code": "context-code-value"}}, fingerprint=["tagged"],
    )

    event = sentry_events[0]
    assert event["tags"]["code"] == "tag-code-value"
    assert event["contexts"]["details"]["code"] == "context-code-value"


# ── Raw bodies ────────────────────────────────────────────────────────────────

def test_malformed_json_body_is_not_sent_as_raw_text(client, sentry_events):
    client.post("/__boom", content='{"password": "raw-json-pw-6", "oops": ', headers={"content-type": "application/json"})

    event = only_event(sentry_events)
    assert_absent(event, ["raw-json-pw-6"])


def test_plain_text_body_is_not_sent_as_raw_text(client, sentry_events):
    client.post("/__boom", content="password=raw-text-pw-7", headers={"content-type": "text/plain"})

    event = only_event(sentry_events)
    assert_absent(event, ["raw-text-pw-7"])


# ── Guard: every sensitive-looking body field must be in the denylist ─────────

SENSITIVE_NAME = re.compile(r"password|passwd|token|secret|code|nonce|credential", re.IGNORECASE)
# Harmless names that only look sensitive: flags, timestamps and enum-like codes, never secrets.
HARMLESS_FIELD_NAMES = {"has_password", "password_changed_at", "issue_code"}


def _annotation_models(annotation, seen):
    """Pydantic models reachable from a type annotation, through unions, lists, dicts and Annotated."""
    if isinstance(annotation, type) and issubclass(annotation, BaseModel):
        if annotation not in seen:
            seen.add(annotation)
            yield annotation
        return
    for arg in typing.get_args(annotation):
        yield from _annotation_models(arg, seen)


def _alias_names(value):
    if isinstance(value, str):
        yield value
    for choice in getattr(value, "choices", ()):  # AliasChoices
        yield from _alias_names(choice)
    for part in getattr(value, "path", ())[:1]:  # AliasPath: its first segment is the wire key
        yield from _alias_names(part)


def _dependants(dependant):
    yield dependant
    for sub in dependant.dependencies:
        yield from _dependants(sub)


def discover_body_field_names():
    names, seen, pending = set(), set(), []
    for route in api.main.app.routes:
        if not isinstance(route, APIRoute):
            continue
        for dependant in _dependants(route.dependant):
            for param in dependant.body_params:
                names.add(param.alias)
                pending.extend(_annotation_models(param.field_info.annotation, seen))
    while pending:
        model = pending.pop()
        for field_name, field in model.model_fields.items():
            names.update((field_name, *_alias_names(field.alias), *_alias_names(field.validation_alias)))
            pending.extend(_annotation_models(field.annotation, seen))
    return names


def test_body_field_discovery_finds_known_fields():
    names = discover_body_field_names()

    assert {"new_password", "password", "identity_token", "activity_token"} <= names


def test_every_sensitive_looking_body_field_is_in_the_sentry_denylist():
    covered = {name.lower() for name in monitoring.SENTRY_DENYLIST}
    unlisted = sorted(
        name for name in discover_body_field_names()
        if SENSITIVE_NAME.search(name) and name.lower() not in covered and name not in HARMLESS_FIELD_NAMES
    )

    assert not unlisted, (
        f"Request body fields {unlisted} look sensitive but are not in monitoring.SENTRY_DENYLIST, "
        "so their values would reach Sentry. Add each (lowercase) to SENTRY_DENYLIST, or to "
        "HARMLESS_FIELD_NAMES in this test if it never holds a secret."
    )
