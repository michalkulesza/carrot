import uuid
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from api import main
from api.login_limits import LOGIN_FAILURE_GLOBAL_LIMITS, LOGIN_FAILURE_LIMITS, LOGIN_IP_LIMITS
from api.users import SHOWCASE_EMAIL, UserManager, get_user_manager

PROXY_PEER = ("172.18.0.1", 50000)  # Caddy via the Docker bridge
EMAIL = "cook@example.com"
PASSWORD = "correct-horse"


class FakeUserDb:
    """Just enough of SQLAlchemyUserDatabase for UserManager.authenticate."""

    def __init__(self, users):
        self.users = users

    async def get_by_email(self, email):
        return self.users.get(email.lower())


@pytest.fixture
def client():
    hashed = UserManager(FakeUserDb({})).password_helper.hash(PASSWORD)
    users = {
        email: SimpleNamespace(id=uuid.uuid4(), email=email, hashed_password=hashed, is_active=True, is_verified=True, has_password=True, token_version=0)
        for email in (EMAIL, SHOWCASE_EMAIL)
    }

    async def manager():
        yield UserManager(FakeUserDb(users))

    main.app.dependency_overrides[get_user_manager] = manager
    yield TestClient(main.app, client=PROXY_PEER)
    main.app.dependency_overrides.clear()


def login(client, username, password, ip="203.0.113.7"):
    return client.post(
        "/api/auth/jwt/login",
        data={"username": username, "password": password},
        headers={"X-Forwarded-For": ip},
    )


def test_ip_limit_blocks_any_account_with_retry_after(client):
    per_window = LOGIN_IP_LIMITS[0]
    for index in range(per_window.count):
        assert login(client, f"user{index}@example.com", "nope").status_code == 400

    blocked = login(client, EMAIL, PASSWORD)
    assert blocked.status_code == 429
    assert blocked.json()["detail"] == "TOO_MANY_REQUESTS"
    assert 0 < int(blocked.headers["Retry-After"]) <= per_window.window_seconds
    assert login(client, EMAIL, PASSWORD, ip="198.51.100.9").status_code == 200


def test_failures_lock_only_the_attacking_ip_and_username(client):
    for _ in range(LOGIN_FAILURE_LIMITS[0].count):
        assert login(client, EMAIL, "wrong", ip="192.0.2.1").status_code == 400

    blocked = login(client, EMAIL.upper(), PASSWORD, ip="192.0.2.1")
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0
    # The owner connecting from another IP is unaffected.
    assert login(client, EMAIL, PASSWORD, ip="198.51.100.9").status_code == 200


def test_distributed_failures_hit_the_global_username_limit(client):
    for index in range(LOGIN_FAILURE_GLOBAL_LIMITS[0].count):
        assert login(client, EMAIL, "wrong", ip=f"10.1.{index // 200}.{index % 200}").status_code == 400

    blocked = login(client, EMAIL, PASSWORD, ip="198.51.100.77")
    assert blocked.status_code == 429


def test_successful_logins_do_not_count_toward_username_lock(client):
    failures = LOGIN_FAILURE_LIMITS[0].count
    for index in range(failures - 1):
        assert login(client, EMAIL, "typo", ip=f"192.0.2.{index}").status_code == 400
    for index in range(3):
        assert login(client, EMAIL, PASSWORD, ip=f"198.51.100.{index}").status_code == 200


def test_showcase_is_exempt_from_username_lock(client):
    for index in range(LOGIN_FAILURE_LIMITS[0].count + 2):
        assert login(client, SHOWCASE_EMAIL, "wrong", ip=f"192.0.2.{index}").status_code == 400
    assert login(client, SHOWCASE_EMAIL, PASSWORD, ip="192.0.2.250").status_code == 200
