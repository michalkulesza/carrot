import json
import time
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI, Request, Response
from fastapi.testclient import TestClient
from fastapi_users.jwt import decode_jwt, generate_jwt

from api import auth_cookie
from api.auth_cookie import (
    ABSOLUTE_SESSION_SECONDS,
    COOKIE_MAX_AGE,
    HOST_COOKIE_NAME,
    LEGACY_COOKIE_NAME,
    active_cookie_name,
    COOKIE_RENEW_AFTER_SECONDS,
    JWT_AUDIENCE,
    AuthCookieRenewalMiddleware,
    renewed_cookie_token,
)
from api.config import Settings, settings
from api.signing_keys import SESSION, derive_key
from api.users import BEARER_TOKEN_LIFETIME, cookie_transport, get_cookie_jwt_strategy, issue_auth_response


def _request(**headers: str) -> Request:
    scope = {"type": "http", "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()]}
    return Request(scope)


def _cookie_header(response: Response) -> str:
    return response.headers["set-cookie"]


@pytest.mark.parametrize(
    ("environment", "override", "secure"),
    [
        ("development", None, False),
        ("test", None, False),
        ("production", None, True),
        ("staging", None, True),
        ("production", False, False),
        ("development", True, True),
    ],
)
def test_auth_cookie_secure_follows_environment(environment, override, secure):
    configured = Settings(_env_file=None, sentry_environment=environment, cookie_secure=override)  # type: ignore[call-arg]
    assert configured.auth_cookie_secure is secure


@pytest.mark.asyncio
@pytest.mark.parametrize(("environment", "secure"), [("development", False), ("production", True)])
async def test_every_cookie_path_uses_the_environment_secure_flag(monkeypatch, environment, secure):
    monkeypatch.setattr(settings, "sentry_environment", environment)
    user = SimpleNamespace(id=uuid.uuid4(), token_version=0)

    headers = [
        _cookie_header(await issue_auth_response(user, _request(), {"is_new_user": False})),  # type: ignore[arg-type]
        _cookie_header(await cookie_transport.get_login_response("token")),
        _cookie_header(await cookie_transport.get_logout_response()),
    ]

    for header in headers:
        assert header.startswith(f"{active_cookie_name()}=")
        assert "HttpOnly" in header
        assert "SameSite=lax" in header
        assert ("Secure" in header) is secure


@pytest.mark.asyncio
async def test_issue_auth_response_uses_short_cookie_and_long_bearer_token(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    user = SimpleNamespace(id=uuid.uuid4(), token_version=0)

    response = await issue_auth_response(user, _request())  # type: ignore[arg-type]

    bearer = decode_jwt(json.loads(response.body)["access_token"], derive_key(SESSION), JWT_AUDIENCE)
    cookie_token = _cookie_header(response).split(";")[0].split("=", 1)[1]
    cookie_claims = decode_jwt(cookie_token, derive_key(SESSION), JWT_AUDIENCE)
    now = time.time()
    assert abs(bearer["exp"] - (now + BEARER_TOKEN_LIFETIME)) < 60
    assert abs(cookie_claims["exp"] - (now + COOKIE_MAX_AGE)) < 60
    assert f"Max-Age={COOKIE_MAX_AGE}" in _cookie_header(response)


def _token_issued(seconds_ago: int, lifetime: int = COOKIE_MAX_AGE) -> str:
    # generate_jwt sets exp = now + lifetime, so a shorter lifetime looks like an older token.
    return generate_jwt({"sub": "user-1", "aud": JWT_AUDIENCE}, derive_key(SESSION), lifetime - seconds_ago)


def test_fresh_cookie_token_is_not_renewed():
    assert renewed_cookie_token(_token_issued(60)) is None


def test_day_old_cookie_token_is_renewed_with_full_lifetime():
    renewed = renewed_cookie_token(_token_issued(COOKIE_RENEW_AFTER_SECONDS + 60))

    assert renewed is not None
    claims = decode_jwt(renewed, derive_key(SESSION), JWT_AUDIENCE)
    assert claims["sub"] == "user-1"
    assert abs(claims["exp"] - (time.time() + COOKIE_MAX_AGE)) < 60


def test_invalid_or_expired_cookie_token_is_not_renewed():
    assert renewed_cookie_token("not-a-jwt") is None
    expired = generate_jwt({"sub": "user-1", "aud": JWT_AUDIENCE}, derive_key(SESSION), -10)
    assert renewed_cookie_token(expired) is None
    forged = generate_jwt({"sub": "user-1", "aud": JWT_AUDIENCE}, "another-secret", COOKIE_MAX_AGE)
    assert renewed_cookie_token(forged) is None


def test_legacy_30_day_cookie_token_is_not_renewed_until_inside_the_new_window():
    assert renewed_cookie_token(_token_issued(60, lifetime=BEARER_TOKEN_LIFETIME)) is None


def _renewal_app() -> TestClient:
    app = FastAPI()

    @app.get("/ok")
    def ok():
        return {"ok": True}

    @app.get("/denied")
    def denied():
        return Response(status_code=401)

    @app.post("/logout")
    def logout():
        return auth_cookie.clear_auth_cookie(Response(status_code=204))

    app.add_middleware(AuthCookieRenewalMiddleware)
    return TestClient(app)


def test_middleware_renews_old_cookie_on_success_only(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    client = _renewal_app()
    old_token = _token_issued(COOKIE_RENEW_AFTER_SECONDS + 60)
    client.cookies.set(active_cookie_name(), old_token)

    ok = client.get("/ok")
    renewed_header = ok.headers.get("set-cookie", "")
    assert renewed_header.startswith(f"{active_cookie_name()}=")
    assert "Secure" in renewed_header and "HttpOnly" in renewed_header

    client.cookies.set(active_cookie_name(), old_token)
    assert "set-cookie" not in client.get("/denied").headers


def test_middleware_leaves_logout_and_fresh_cookies_alone():
    client = _renewal_app()
    client.cookies.set(active_cookie_name(), _token_issued(COOKIE_RENEW_AFTER_SECONDS + 60))

    logout_cookies = client.post("/logout").headers.get_list("set-cookie")
    assert len(logout_cookies) == 1 and "Max-Age=0" in logout_cookies[0]

    client.cookies.set(active_cookie_name(), _token_issued(60))
    assert "set-cookie" not in client.get("/ok").headers


# ---- bearer token only for native clients ------------------------------------------------------


@pytest.mark.asyncio
@pytest.mark.parametrize("headers", [{"Origin": "https://app.carrot.xcxz.xyz"}, {"Sec-Fetch-Site": "same-origin"}])
async def test_browser_sign_in_gets_the_cookie_but_no_token_in_the_body(headers):
    user = SimpleNamespace(id=uuid.uuid4(), token_version=0)

    response = await issue_auth_response(user, _request(**headers), {"is_new_user": True})  # type: ignore[arg-type]

    assert json.loads(response.body) == {"is_new_user": True}
    assert _cookie_header(response).startswith(f"{active_cookie_name()}=")


@pytest.mark.asyncio
async def test_native_sign_in_without_origin_still_gets_the_bearer_token():
    user = SimpleNamespace(id=uuid.uuid4(), token_version=0)

    response = await issue_auth_response(user, _request())  # type: ignore[arg-type]

    assert json.loads(response.body)["token_type"] == "bearer"


# ---- token_version and the absolute session cap ------------------------------------------------


class _Manager:
    def __init__(self, user):
        self.user = user

    def parse_id(self, value):
        return uuid.UUID(value)

    async def get(self, user_id):
        return self.user


def _user(version: int = 0):
    return SimpleNamespace(id=uuid.uuid4(), token_version=version)


async def _read(token, user):
    return await get_cookie_jwt_strategy().read_token(token, _Manager(user))


@pytest.mark.asyncio
async def test_token_carries_version_and_is_rejected_after_a_bump():
    user = _user(2)
    token = await get_cookie_jwt_strategy().write_token(user)

    assert decode_jwt(token, derive_key(SESSION), JWT_AUDIENCE)["tv"] == 2
    assert await _read(token, user) is user
    user.token_version = 3
    assert await _read(token, user) is None


@pytest.mark.asyncio
async def test_legacy_token_without_claims_counts_as_version_zero():
    user = _user(0)
    legacy = generate_jwt({"sub": str(user.id), "aud": JWT_AUDIENCE}, derive_key(SESSION), COOKIE_MAX_AGE)

    assert await _read(legacy, user) is user
    user.token_version = 1
    assert await _read(legacy, user) is None


@pytest.mark.asyncio
async def test_token_past_the_absolute_cap_is_rejected_even_if_unexpired():
    user = _user()
    old = int(time.time()) - ABSOLUTE_SESSION_SECONDS - 60
    token = generate_jwt(
        {"sub": str(user.id), "aud": JWT_AUDIENCE, "tv": 0, "auth_time": old}, derive_key(SESSION), COOKIE_MAX_AGE
    )

    assert await _read(token, user) is None


def test_renewal_keeps_auth_time_and_version():
    auth_time = int(time.time()) - 3 * 24 * 3600
    old = generate_jwt(
        {"sub": "user-1", "aud": JWT_AUDIENCE, "tv": 4, "auth_time": auth_time}, derive_key(SESSION), COOKIE_MAX_AGE - 2 * 86400
    )

    renewed = renewed_cookie_token(old)

    assert renewed is not None
    claims = decode_jwt(renewed, derive_key(SESSION), JWT_AUDIENCE)
    assert (claims["tv"], claims["auth_time"]) == (4, auth_time)


def test_renewal_never_extends_past_the_absolute_cap():
    now = time.time()
    auth_time = int(now) - ABSOLUTE_SESSION_SECONDS + 2 * 86400  # two days of session left
    old = generate_jwt(
        {"sub": "user-1", "aud": JWT_AUDIENCE, "tv": 0, "auth_time": auth_time}, derive_key(SESSION), COOKIE_MAX_AGE - 2 * 86400
    )

    claims = decode_jwt(renewed_cookie_token(old), derive_key(SESSION), JWT_AUDIENCE)  # type: ignore[arg-type]
    assert abs(claims["exp"] - (auth_time + ABSOLUTE_SESSION_SECONDS)) < 5

    expired_session = generate_jwt(
        {"sub": "user-1", "aud": JWT_AUDIENCE, "auth_time": int(now) - ABSOLUTE_SESSION_SECONDS - 10},
        derive_key(SESSION),
        COOKIE_MAX_AGE - 2 * 86400,
    )
    assert renewed_cookie_token(expired_session) is None


# ---- credential changes through the user manager, and log out everywhere ----------------------


@pytest.mark.asyncio
async def test_manager_update_of_password_or_email_bumps_the_version(monkeypatch):
    from fastapi_users import BaseUserManager

    from api.users import UserManager, UserUpdate

    user = _user(1)
    user.email = "a@example.com"
    user_db = SimpleNamespace(update=AsyncMock(side_effect=lambda u, d: SimpleNamespace(**{**vars(u), **d})))
    monkeypatch.setattr(BaseUserManager, "update", AsyncMock(return_value=user))
    manager = UserManager(user_db)  # type: ignore[arg-type]

    await manager.update(UserUpdate(nickname="x"), user)
    user_db.update.assert_not_awaited()
    result = await manager.update(UserUpdate(password="longenough1"), user)
    assert result.token_version == 2
    await manager.on_after_reset_password(user)
    assert user_db.update.await_args.args[1] == {"token_version": 2}


@pytest.mark.asyncio
async def test_logout_all_bumps_version_and_clears_cookie_idempotently():
    from api.routes.auth import logout_all

    user = SimpleNamespace(id=uuid.uuid4(), email="me@example.com")
    session = SimpleNamespace(execute=AsyncMock(), commit=AsyncMock())

    for _ in range(2):
        response = await logout_all.logout_all(user, session)  # type: ignore[arg-type]
        assert response.status_code == 204
        assert "Max-Age=0" in _cookie_header(response)
    assert session.execute.await_count == 2
    assert "token_version" in str(session.execute.await_args.args[0])


@pytest.mark.asyncio
async def test_logout_all_leaves_the_shared_showcase_account_alone():
    from api.routes.auth import logout_all
    from api.users import SHOWCASE_EMAIL

    user = SimpleNamespace(id=uuid.uuid4(), email=SHOWCASE_EMAIL)
    session = SimpleNamespace(execute=AsyncMock(), commit=AsyncMock())

    response = await logout_all.logout_all(user, session)  # type: ignore[arg-type]

    assert response.status_code == 204
    session.execute.assert_not_awaited()


# ---- __Host- cookie name and the legacy-name transition ---------------------------------------


def test_cookie_name_is_host_prefixed_only_when_secure(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    assert active_cookie_name() == HOST_COOKIE_NAME == "__Host-pk_auth"
    monkeypatch.setattr(settings, "sentry_environment", "development")
    assert active_cookie_name() == LEGACY_COOKIE_NAME


def test_secure_cookie_meets_host_prefix_requirements_and_expires_legacy(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    cookies = auth_cookie.set_auth_cookie(Response(), "tok").headers.getlist("set-cookie")

    host = next(c for c in cookies if c.startswith("__Host-pk_auth=tok"))
    assert "Secure" in host and "Path=/" in host and "Domain" not in host
    legacy = next(c for c in cookies if c.startswith("pk_auth="))
    assert "Max-Age=0" in legacy

    cleared = auth_cookie.clear_auth_cookie(Response()).headers.getlist("set-cookie")
    assert {c.split("=", 1)[0] for c in cleared} == {"__Host-pk_auth", "pk_auth"}
    assert all("Max-Age=0" in c for c in cleared)


def test_legacy_cookie_is_still_read_and_swapped_for_the_new_one(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    client = _renewal_app()
    client.cookies.set(LEGACY_COOKIE_NAME, _token_issued(COOKIE_RENEW_AFTER_SECONDS + 60))

    cookies = client.get("/ok").headers.get_list("set-cookie")

    assert any(c.startswith("__Host-pk_auth=") and "Max-Age=0" not in c for c in cookies)
    assert any(c.startswith("pk_auth=;") or c.startswith('pk_auth="";') for c in cookies)


def test_read_auth_cookie_prefers_new_name_and_falls_back(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    assert auth_cookie.read_auth_cookie({"pk_auth": "old"}) == "old"
    assert auth_cookie.read_auth_cookie({"pk_auth": "old", "__Host-pk_auth": "new"}) == "new"
    assert auth_cookie.read_auth_cookie({}) is None
