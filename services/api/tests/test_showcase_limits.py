import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException, Response
from fastapi.testclient import TestClient
from starlette.requests import Request

from api import main, rate_limit, showcase_limits
from api.database import get_async_session
from api.models import ImportJobCreate, ImportJobKind
from api.routes.imports import enqueue_job
from api.showcase_limits import BUCKETS, IMPORT_BUCKET, LOGIN_BUCKET
from api.users import SHOWCASE_EMAIL, current_active_user, get_user_manager

SHOWCASE_USER = SimpleNamespace(id=uuid.uuid4(), email=SHOWCASE_EMAIL, nickname="Showcase")
REGULAR_USER = SimpleNamespace(id=uuid.uuid4(), email="someone@example.com", nickname="Someone")
PROXY_PEER = ("172.18.0.1", 50000)  # Caddy via the Docker bridge


@pytest.fixture(autouse=True)
def fresh_limiter():
    rate_limit.limiter.reset()
    yield
    rate_limit.limiter.reset()
    main.app.dependency_overrides.clear()


# ── Demo seeding ─────────────────────────────────────────────────────────────

@pytest.mark.asyncio
@pytest.mark.parametrize("environment", ["production", "staging"])
async def test_demo_users_not_seeded_outside_development(monkeypatch, environment):
    monkeypatch.setattr(main.settings, "sentry_environment", environment)
    session_maker = AsyncMock(side_effect=AssertionError("must not open a session"))
    monkeypatch.setattr(main, "async_session_maker", session_maker)

    await main._seed_demo_user()

    session_maker.assert_not_called()


@pytest.mark.asyncio
async def test_demo_users_seeded_in_development(monkeypatch):
    monkeypatch.setattr(main.settings, "sentry_environment", "development")
    created = []

    class FakeSessionContext:
        async def __aenter__(self):
            return object()

        async def __aexit__(self, *exc):
            return False

    class FakeManager:
        def __init__(self, _user_db):
            pass

        async def create(self, user_create):
            created.append(user_create.email)

    monkeypatch.setattr(main, "async_session_maker", FakeSessionContext)
    monkeypatch.setattr(main, "SQLAlchemyUserDatabase", lambda session, model: None)
    monkeypatch.setattr(main, "UserManager", FakeManager)

    await main._seed_demo_user()

    assert created == ["demo@demo.com", "alt@demo.com"]


# ── Showcase login rate limit ────────────────────────────────────────────────

def _login_client() -> TestClient:
    class RejectingManager:
        async def authenticate(self, _credentials):
            return None

    async def fake_manager():
        yield RejectingManager()

    main.app.dependency_overrides[get_user_manager] = fake_manager
    return TestClient(main.app, client=PROXY_PEER)


def _login(client: TestClient, username: str, ip: str = "203.0.113.7", path: str = "/api/auth/jwt/login"):
    return client.post(path, data={"username": username, "password": "showcase"}, headers={"X-Forwarded-For": ip})


def test_showcase_login_is_rate_limited_per_ip_with_retry_after():
    client = _login_client()
    per_ip = BUCKETS[LOGIN_BUCKET].per_ip[0]

    for _ in range(per_ip.count):
        assert _login(client, SHOWCASE_EMAIL).status_code == 400

    blocked = _login(client, "Showcase@Demo.com", path="/api/auth/cookie/login")
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= per_ip.window_seconds

    # Another visitor's IP is unaffected.
    assert _login(client, SHOWCASE_EMAIL, ip="198.51.100.9").status_code == 400


def test_showcase_login_account_cap_spans_ips(monkeypatch):
    monkeypatch.setitem(BUCKETS, LOGIN_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(100, 60),), per_account=(showcase_limits.Limit(3, 60),),
    ))
    client = _login_client()

    for index in range(3):
        assert _login(client, SHOWCASE_EMAIL, ip=f"192.0.2.{index}").status_code == 400

    assert _login(client, SHOWCASE_EMAIL, ip="192.0.2.99").status_code == 429


def test_showcase_account_cap_does_not_touch_other_accounts(monkeypatch):
    monkeypatch.setitem(BUCKETS, LOGIN_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(100, 60),), per_account=(showcase_limits.Limit(1, 60),),
    ))
    client = _login_client()
    assert _login(client, SHOWCASE_EMAIL, ip="192.0.2.1").status_code == 400
    assert _login(client, SHOWCASE_EMAIL, ip="192.0.2.2").status_code == 429
    assert _login(client, "someone@example.com", ip="192.0.2.3").status_code == 400


# ── Showcase cost caps ───────────────────────────────────────────────────────

def _retry_client(user) -> TestClient:
    class NoJobSession:
        async def scalar(self, _statement):
            return None

    main.app.dependency_overrides[current_active_user] = lambda: user
    main.app.dependency_overrides[get_async_session] = lambda: NoJobSession()
    return TestClient(main.app, client=PROXY_PEER)


def _small_import_bucket(monkeypatch, per_ip: int = 3) -> None:
    """Tiny per-IP cap with a roomy account cap, so the per-IP limit is what trips first."""
    monkeypatch.setitem(BUCKETS, IMPORT_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(per_ip, 60),), per_account=(showcase_limits.Limit(1000, 60),),
    ))


def test_showcase_import_per_ip_limit_is_fifty_per_week():
    assert BUCKETS[IMPORT_BUCKET].per_ip == (showcase_limits.Limit(50, showcase_limits.WEEK),)
    assert showcase_limits.WEEK == 7 * 24 * 60 * 60


def test_showcase_import_actions_are_capped(monkeypatch):
    _small_import_bucket(monkeypatch)
    client = _retry_client(SHOWCASE_USER)
    per_ip = BUCKETS[IMPORT_BUCKET].per_ip[0]
    url = f"/api/imports/jobs/{uuid.uuid4()}/retry"

    for _ in range(per_ip.count):
        assert client.post(url, headers={"X-Forwarded-For": "203.0.113.7"}).status_code == 404

    blocked = client.post(url, headers={"X-Forwarded-For": "203.0.113.7"})
    assert blocked.status_code == 429
    assert blocked.json()["detail"] == "showcase_rate_limited"
    assert 0 < int(blocked.headers["Retry-After"]) <= per_ip.window_seconds


def test_regular_user_imports_are_not_capped(monkeypatch):
    _small_import_bucket(monkeypatch)
    client = _retry_client(REGULAR_USER)
    url = f"/api/imports/jobs/{uuid.uuid4()}/retry"
    for _ in range(BUCKETS[IMPORT_BUCKET].per_ip[0].count + 3):
        assert client.post(url).status_code == 404


class FakeEnqueueSession:
    def __init__(self):
        self.jobs_by_key = {}

    async def scalar(self, statement):
        if "count(" in str(statement):
            return 0
        key = statement.compile().params.get("idempotency_key_1")
        return self.jobs_by_key.get(key)

    def add(self, job):
        job.id = uuid.uuid4()
        self.jobs_by_key[job.idempotency_key] = job

    async def flush(self):
        pass

    async def commit(self):
        pass


def _request(ip: str = "203.0.113.7") -> Request:
    return Request({"type": "http", "headers": [(b"x-forwarded-for", ip.encode())], "client": ("172.18.0.1", 1)})


@pytest.mark.asyncio
async def test_showcase_enqueue_cap_ignores_idempotent_replays(monkeypatch):
    _small_import_bucket(monkeypatch)
    monkeypatch.setattr(enqueue_job, "_event_for_job", AsyncMock())
    monkeypatch.setattr(enqueue_job, "_job_out", lambda job, _name: job)
    monkeypatch.setattr(enqueue_job, "_creator_name", AsyncMock(return_value=None))
    session = FakeEnqueueSession()
    limit = BUCKETS[IMPORT_BUCKET].per_ip[0].count

    async def enqueue(key):
        body = ImportJobCreate(kind=ImportJobKind.URL, input={"url": "https://example.com/r"}, idempotency_key=key)
        return await enqueue_job.enqueue_import_job(body, Response(), SHOWCASE_USER, session, uuid.uuid4(), _request())

    keys = [uuid.uuid4() for _ in range(limit)]
    for key in keys:
        await enqueue(key)
        await enqueue(key)  # double tap replays the same job without spending quota

    with pytest.raises(HTTPException) as error:
        await enqueue(uuid.uuid4())
    assert error.value.status_code == 429
    assert "Retry-After" in error.value.headers


# ── Client IP extraction ─────────────────────────────────────────────────────

def test_forwarded_for_trusted_only_from_proxy_peer():
    from api.rate_limit import client_ip  # shared helper

    def request(peer: str, forwarded: str) -> Request:
        return Request({"type": "http", "headers": [(b"x-forwarded-for", forwarded.encode())], "client": (peer, 1)})

    assert client_ip(request("172.18.0.1", "1.2.3.4, 203.0.113.7")) == "203.0.113.7"
    assert client_ip(request("127.0.0.1", "203.0.113.7")) == "203.0.113.7"
    # A direct public peer can't spoof its address via the header.
    assert client_ip(request("8.8.8.8", "203.0.113.7")) == "8.8.8.8"


def test_generic_rate_limit_dependency_returns_429_with_retry_after():
    from fastapi import Depends, FastAPI

    from api.rate_limit import Limit, rate_limit

    app = FastAPI()

    @app.post("/x", dependencies=[Depends(rate_limit("test-x", Limit(2, 60)))])
    async def endpoint() -> dict:
        return {}

    client = TestClient(app, client=PROXY_PEER)
    assert [client.post("/x").status_code for _ in range(2)] == [200, 200]
    blocked = client.post("/x")
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= 60
