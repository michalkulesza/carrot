"""Shared Sentry test plumbing: a recording transport and the fixtures that run the real init_sentry()."""

import sentry_sdk
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sentry_sdk.integrations.logging import unignore_logger, unignore_logger_for_sentry_logs
from sentry_sdk.transport import Transport

import api.main
from api.services import monitoring


class RecordingTransport(Transport):
    def __init__(self):
        super().__init__()
        self.events = []
        self.logs = []

    def capture_envelope(self, envelope):
        for item in envelope.items:
            if item.type == "event":
                self.events.append(item.payload.json)
            elif item.type == "log":
                self.logs.extend(item.payload.json["items"])


@pytest.fixture
def sentry_transport(production_sentry, monkeypatch):
    """The recorder behind the real init_sentry(); only the transport is swapped. Read `.logs` after sentry_sdk.flush()."""
    transport = RecordingTransport()
    real_init = sentry_sdk.init
    monkeypatch.setattr(monitoring.sentry_sdk, "init", lambda **kwargs: real_init(**kwargs, transport=transport))
    global_scope = sentry_sdk.get_global_scope()
    previous_client = global_scope.client

    monitoring.init_sentry()
    try:
        yield transport
    finally:
        if global_scope.client is not None:
            global_scope.client.close()
        global_scope.set_client(previous_client)
        sentry_sdk.get_isolation_scope().clear()
        sentry_sdk.get_current_scope().clear()
        for name in getattr(monitoring, "SENTRY_SILENCED_LOGGERS", ()):
            unignore_logger(name)
            unignore_logger_for_sentry_logs(name)


@pytest.fixture
def sentry_events(sentry_transport):
    return sentry_transport.events


@pytest.fixture
def app(sentry_events):
    """Built after init (as main.py does) so the FastAPI integration patches these route handlers."""
    app = FastAPI()
    app.include_router(api.main.app.router)

    @app.post("/__boom")
    async def boom():
        raise RuntimeError("boom")

    return app


@pytest.fixture
def client(app):
    return TestClient(app, raise_server_exceptions=False)
