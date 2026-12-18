import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from fastapi_users import exceptions
from fastapi_users.jwt import decode_jwt, generate_jwt

from api.auth_cookie import ABSOLUTE_SESSION_SECONDS, COOKIE_MAX_AGE, JWT_AUDIENCE, active_cookie_name, renewed_cookie_token
from api.bearer_session import renewed_bearer_token
from api.signing_keys import SESSION, derive_key
from api.routes.auth import renew_session
from api.users import (
    BEARER_ABSOLUTE_SESSION_SECONDS,
    BEARER_TOKEN_LIFETIME,
    get_cookie_jwt_strategy,
    get_jwt_strategy,
    get_user_manager,
    is_bearer_token,
)

DAY = 24 * 3600


class _Manager:
    def __init__(self, user):
        self.user = user

    def parse_id(self, value):
        return uuid.UUID(value)

    async def get(self, user_id):
        if self.user is None:
            raise exceptions.UserNotExists()
        return self.user


def _user(version: int = 0, active: bool = True):
    return SimpleNamespace(id=uuid.uuid4(), token_version=version, is_active=active)


def _token(user, *, age: float = 0, lifetime: int = BEARER_TOKEN_LIFETIME, kind: str | None = "bearer", **extra) -> str:
    """A token whose sign-in was `age` seconds ago and that expires `lifetime` seconds after it."""
    auth_time = int(time.time() - age)
    claims = {"sub": str(user.id), "aud": JWT_AUDIENCE, "tv": user.token_version, "auth_time": auth_time, **extra}
    if kind:
        claims["kind"] = kind
    return generate_jwt(claims, derive_key(SESSION), int(lifetime - age))


def _claims(token: str) -> dict:
    return decode_jwt(token, derive_key(SESSION), JWT_AUDIENCE)


def _client(user) -> TestClient:
    app = FastAPI()
    app.include_router(renew_session.router, prefix="/api/auth")
    app.dependency_overrides[get_user_manager] = lambda: _Manager(user)
    return TestClient(app)


def _renew(client: TestClient, token: str | None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.post("/api/auth/renew-session", headers=headers)


async def _read_bearer(token, user):
    return await get_jwt_strategy().read_token(token, _Manager(user))


async def _read_cookie(token, user):
    return await get_cookie_jwt_strategy().read_token(token, _Manager(user))


# ---- the pure renewal function ----------------------------------------------------------------


def test_day_old_token_is_renewed_with_same_version_and_auth_time():
    user = _user(3)
    old = _token(user, age=2 * DAY)

    renewed = renewed_bearer_token(old)

    assert renewed is not None
    claims, old_claims = _claims(renewed), _claims(old)
    assert (claims["sub"], claims["tv"], claims["auth_time"], claims["kind"]) == (
        old_claims["sub"],
        3,
        old_claims["auth_time"],
        "bearer",
    )
    assert abs(claims["exp"] - (time.time() + BEARER_TOKEN_LIFETIME)) < 60


def test_fresh_token_is_not_renewed():
    assert renewed_bearer_token(_token(_user(), age=60)) is None


def test_expired_tampered_and_garbage_tokens_are_not_renewed():
    user = _user()
    assert renewed_bearer_token("not-a-jwt") is None
    assert renewed_bearer_token(_token(user, age=BEARER_TOKEN_LIFETIME + 10)) is None
    forged = generate_jwt({"sub": str(user.id), "aud": JWT_AUDIENCE, "kind": "bearer"}, "other-secret", 1000)
    assert renewed_bearer_token(forged) is None


def test_renewed_expiry_is_capped_at_the_absolute_limit_and_stops_there():
    user = _user()
    age = BEARER_ABSOLUTE_SESSION_SECONDS - 10 * DAY  # ten days of session left
    old = _token(user, age=age, lifetime=BEARER_TOKEN_LIFETIME + age - 29 * DAY + 3 * DAY)  # expires in ~4 days

    renewed = renewed_bearer_token(old)

    assert renewed is not None
    limit = _claims(old)["auth_time"] + BEARER_ABSOLUTE_SESSION_SECONDS
    assert abs(_claims(renewed)["exp"] - limit) < 5
    assert renewed_bearer_token(renewed) is None  # already at the cap: nothing more to gain


def test_token_past_the_absolute_limit_is_not_renewed():
    old = _token(_user(), age=BEARER_ABSOLUTE_SESSION_SECONDS + DAY, lifetime=BEARER_ABSOLUTE_SESSION_SECONDS + 2 * DAY)
    assert renewed_bearer_token(old) is None


def test_malformed_auth_time_is_never_renewed():
    user = _user()
    for bad in ("yesterday", None, True, [1]):
        token = generate_jwt(
            {"sub": str(user.id), "aud": JWT_AUDIENCE, "kind": "bearer", "auth_time": bad}, derive_key(SESSION), 2 * DAY
        )
        assert renewed_bearer_token(token) is None


def test_old_client_token_without_kind_or_auth_time_renews():
    user = _user()
    legacy = generate_jwt(
        {"sub": str(user.id), "aud": JWT_AUDIENCE}, derive_key(SESSION), BEARER_TOKEN_LIFETIME - 2 * DAY
    )

    renewed = renewed_bearer_token(legacy)

    assert renewed is not None
    claims = _claims(renewed)
    assert claims["tv"] == 0 and claims["kind"] == "bearer"
    assert abs(claims["auth_time"] - (time.time() - 2 * DAY)) < 5


def test_web_cookie_tokens_are_not_renewed_as_bearer():
    user = _user()
    with_kind = _token(user, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind="cookie")
    legacy_with_auth_time = _token(user, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind=None)
    assert renewed_bearer_token(with_kind) is None
    assert renewed_bearer_token(legacy_with_auth_time) is None


def test_web_cookie_renewal_is_unchanged_and_marked_as_cookie():
    user = _user()
    old = _token(user, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind="cookie")

    claims = _claims(renewed_cookie_token(old))  # type: ignore[arg-type]

    assert claims["kind"] == "cookie"
    assert abs(claims["exp"] - (time.time() + COOKIE_MAX_AGE)) < 60

    near_cap = _token(user, age=ABSOLUTE_SESSION_SECONDS - DAY, lifetime=ABSOLUTE_SESSION_SECONDS, kind="cookie")
    capped = _claims(renewed_cookie_token(near_cap, now=time.time()))  # type: ignore[arg-type]
    assert abs(capped["exp"] - (capped["auth_time"] + ABSOLUTE_SESSION_SECONDS)) < 5


# ---- what the strategies accept ---------------------------------------------------------------


@pytest.mark.asyncio
async def test_written_tokens_carry_their_kind():
    user = _user()
    assert _claims(await get_jwt_strategy().write_token(user))["kind"] == "bearer"
    assert _claims(await get_cookie_jwt_strategy().write_token(user))["kind"] == "cookie"


@pytest.mark.asyncio
async def test_bearer_token_is_accepted_past_30_days_but_rejected_past_365():
    user = _user()
    assert await _read_bearer(_token(user, age=200 * DAY, lifetime=BEARER_ABSOLUTE_SESSION_SECONDS), user) is user
    too_old = _token(user, age=BEARER_ABSOLUTE_SESSION_SECONDS + DAY, lifetime=BEARER_ABSOLUTE_SESSION_SECONDS + 5 * DAY)
    assert await _read_bearer(too_old, user) is None


@pytest.mark.asyncio
async def test_renewed_token_is_accepted_past_30_days_from_sign_in():
    user = _user()
    renewed = renewed_bearer_token(_token(user, age=29 * DAY))
    assert renewed is not None
    # Same claims 40 days after sign-in would be past the web limit but is fine for bearer.
    assert await _read_bearer(_token(user, age=40 * DAY, lifetime=BEARER_TOKEN_LIFETIME + 40 * DAY), user) is user


@pytest.mark.asyncio
async def test_bearer_token_in_the_cookie_is_refused_past_30_days():
    user = _user()
    token = _token(user, age=ABSOLUTE_SESSION_SECONDS + DAY, lifetime=BEARER_ABSOLUTE_SESSION_SECONDS)
    assert await _read_bearer(token, user) is user
    assert await _read_cookie(token, user) is None


@pytest.mark.asyncio
async def test_web_cookie_token_gets_only_the_web_limit_from_the_bearer_strategy():
    user = _user()
    past_web_limit = ABSOLUTE_SESSION_SECONDS + DAY
    with_kind = _token(user, age=past_web_limit, lifetime=BEARER_ABSOLUTE_SESSION_SECONDS, kind="cookie")
    assert await _read_bearer(with_kind, user) is None


def test_untyped_tokens_count_as_bearer_only_if_issued_for_the_full_bearer_lifetime():
    user = _user()
    web = _claims(_token(user, age=DAY, lifetime=COOKIE_MAX_AGE, kind=None))
    mobile = _claims(_token(user, age=DAY, lifetime=BEARER_TOKEN_LIFETIME, kind=None))
    assert not is_bearer_token(web)
    assert is_bearer_token(mobile)


@pytest.mark.asyncio
async def test_old_client_token_without_kind_or_auth_time_still_works():
    user = _user()
    legacy = generate_jwt({"sub": str(user.id), "aud": JWT_AUDIENCE}, derive_key(SESSION), BEARER_TOKEN_LIFETIME)
    assert await _read_bearer(legacy, user) is user


@pytest.mark.asyncio
async def test_malformed_auth_time_is_rejected_by_both_strategies():
    user = _user()
    for bad in ("x", True, float("nan")):
        token = generate_jwt(
            {"sub": str(user.id), "aud": JWT_AUDIENCE, "tv": 0, "kind": "bearer", "auth_time": bad},
            derive_key(SESSION),
            DAY,
        )
        assert await _read_bearer(token, user) is None
        assert await _read_cookie(token, user) is None


# ---- POST /api/auth/renew-session -------------------------------------------------------------


def test_route_renews_old_token_without_cookie_and_with_no_store():
    user = _user(2)
    old = _token(user, age=2 * DAY)

    response = _renew(_client(user), old)

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert "set-cookie" not in response.headers
    body = response.json()
    assert body["token_type"] == "bearer"
    assert _claims(body["access_token"])["tv"] == 2


def test_route_returns_null_for_a_fresh_token():
    user = _user()
    response = _renew(_client(user), _token(user, age=60))
    assert response.status_code == 200
    assert response.json() == {"access_token": None, "token_type": "bearer"}


def test_route_rejects_missing_expired_and_tampered_tokens():
    user = _user()
    client = _client(user)
    assert _renew(client, None).status_code == 401
    assert _renew(client, _token(user, age=BEARER_TOKEN_LIFETIME + 10)).status_code == 401
    tampered = _token(user, age=2 * DAY)[:-4] + "AAAA"
    response = _renew(client, tampered)
    assert response.status_code == 401
    assert response.json() == {"detail": "Unauthorized"}


def test_route_rejects_a_session_cookie_without_the_header():
    user = _user()
    client = _client(user)
    client.cookies.set(active_cookie_name(), _token(user, age=2 * DAY))
    assert client.post("/api/auth/renew-session").status_code == 401


def test_route_rejects_token_issued_before_a_version_bump():
    user = _user(0)
    old = _token(user, age=2 * DAY)
    user.token_version = 1
    assert _renew(_client(user), old).status_code == 401


def test_version_bump_after_renewal_kills_old_and_renewed_tokens():
    user = _user(0)
    client = _client(user)
    old = _token(user, age=2 * DAY)
    renewed = _renew(client, old).json()["access_token"]
    assert renewed

    user.token_version = 1

    assert _renew(client, old).status_code == 401
    assert _renew(client, renewed).status_code == 401


def test_route_rejects_deleted_and_inactive_users():
    gone = _user()
    assert _renew(_client(None), _token(gone, age=2 * DAY)).status_code == 401
    inactive = _user(active=False)
    assert _renew(_client(inactive), _token(inactive, age=2 * DAY)).status_code == 401


def test_route_does_not_renew_web_cookie_tokens_presented_as_bearer():
    user = _user()
    client = _client(user)
    for token in (
        _token(user, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind="cookie"),
        _token(user, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind=None),
    ):
        response = _renew(client, token)
        assert response.status_code == 200
        assert response.json()["access_token"] is None


def test_old_token_stays_valid_and_parallel_renewals_all_work():
    user = _user()
    client = _client(user)
    old = _token(user, age=2 * DAY)

    with ThreadPoolExecutor(4) as pool:
        responses = list(pool.map(lambda _: _renew(client, old), range(4)))

    assert [r.status_code for r in responses] == [200] * 4
    for response in responses:
        assert _renew(client, response.json()["access_token"]).status_code == 200
    assert _renew(client, old).status_code == 200


def test_route_renews_an_old_client_token_without_kind_or_auth_time():
    user = _user()
    legacy = generate_jwt({"sub": str(user.id), "aud": JWT_AUDIENCE}, derive_key(SESSION), BEARER_TOKEN_LIFETIME - 2 * DAY)
    assert _renew(_client(user), legacy).json()["access_token"]
