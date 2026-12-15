"""Per-IP / per-email rate limits on the emailed-code auth endpoints."""

from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import code_flow_limits
from api.models import PendingSignup
from api.rate_limit import limiter
from api.routes import auth, signup
from api.routes.auth import request_verify_code as request_verify_code_module
from api.routes.auth import verify_code as verify_code_module
from api.routes.signup import request_email_code as request_email_code_module
from api.routes.signup import request_signup_code as request_signup_code_module
from api.routes.signup import verify_email_code as verify_email_code_module
from api.routes.signup import verify_signup_code as verify_signup_code_module


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeSession:
    """Pending codes keyed by email; no users exist."""

    def __init__(self, store: dict):
        self.store = store

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, stmt):
        if stmt.is_update:
            return FakeResult(1)
        if stmt.is_delete:
            return FakeResult(None)
        entity = stmt.column_descriptions[0]["entity"]
        if entity is PendingSignup:
            return FakeResult(None)
        return FakeResult(None)

    def add(self, row):
        self.store[row.email] = row

    async def commit(self):
        return None

    async def rollback(self):
        return None


@pytest.fixture
def client(monkeypatch):
    limiter.reset()
    state = SimpleNamespace(store={}, sent=[], ip="203.0.113.1")

    async def send_verification_code(email, code, language=None):
        state.sent.append(email)

    for module in (
        request_signup_code_module, request_email_code_module, verify_signup_code_module,
        verify_email_code_module, verify_code_module, request_verify_code_module,
    ):
        monkeypatch.setattr(module, "async_session_maker", lambda: FakeSession(state.store))
    for module in (request_signup_code_module, request_email_code_module, request_verify_code_module):
        monkeypatch.setattr(module, "send_verification_code", send_verification_code)
    monkeypatch.setattr(code_flow_limits, "client_ip", lambda request: state.ip)

    app = FastAPI()
    app.include_router(auth.router, prefix="/api/auth")
    app.include_router(signup.router, prefix="/api/auth")
    test_client = TestClient(app)
    test_client.state = state
    yield test_client
    limiter.reset()


REQUEST_PATHS = ["/api/auth/request-signup-code", "/api/auth/request-email-code", "/api/auth/request-verify-code"]
VERIFY_PATHS = ["/api/auth/verify-signup-code", "/api/auth/verify-email-code", "/api/auth/verify-code"]


@pytest.mark.parametrize("path", REQUEST_PATHS)
def test_code_requests_are_limited_per_ip(client, path):
    limit = code_flow_limits.CODE_REQUEST_PER_IP[0].count
    for i in range(limit):
        assert client.post(path, json={"email": f"user{i}@example.com"}).status_code == 200

    response = client.post(path, json={"email": "another@example.com"})

    assert response.status_code == 429
    assert response.json()["detail"] == "TOO_MANY_REQUESTS"
    assert int(response.headers["Retry-After"]) > 0

    client.state.ip = "198.51.100.7"
    assert client.post(path, json={"email": "another@example.com"}).status_code == 200


def test_code_requests_are_limited_per_email_across_ips_and_endpoints(client):
    limit = code_flow_limits.CODE_REQUEST_PER_EMAIL[0].count
    for i in range(limit):
        client.state.ip = f"198.51.100.{i}"
        path = REQUEST_PATHS[i % 2]
        assert client.post(path, json={"email": "Victim@Example.com", "resend": True}).status_code == 200

    client.state.ip = "192.0.2.99"
    response = client.post(REQUEST_PATHS[0], json={"email": "victim@example.com"})

    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) > 0
    assert client.post(REQUEST_PATHS[0], json={"email": "someone@example.com"}).status_code == 200


@pytest.mark.parametrize("path", VERIFY_PATHS)
def test_code_verification_is_limited_per_ip(client, path):
    limit = code_flow_limits.CODE_VERIFY_PER_IP[0].count
    for i in range(limit):
        response = client.post(path, json={"email": f"user{i}@example.com", "code": "000000"})
        assert response.status_code == 400

    response = client.post(path, json={"email": "user0@example.com", "code": "000000"})

    assert response.status_code == 429
    assert int(response.headers["Retry-After"]) > 0


def test_legitimate_signup_flow_is_not_limited(client):
    email = "new@example.com"
    assert client.post(REQUEST_PATHS[0], json={"email": email}).json() == {"detail": "ok", "code_pending": False}
    assert client.state.sent == [email]
    # A typo then a resend stays well within the limits.
    assert client.post(VERIFY_PATHS[0], json={"email": email, "code": "000000"}).status_code == 400
    assert client.post(REQUEST_PATHS[0], json={"email": email, "resend": True}).status_code == 200
