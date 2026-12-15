import json
import time
import uuid
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient
from fastapi_users.jwt import decode_jwt, generate_jwt

from api import auth_cookie
from api.auth_cookie import (
    COOKIE_MAX_AGE,
    COOKIE_NAME,
    COOKIE_RENEW_AFTER_SECONDS,
    JWT_AUDIENCE,
    AuthCookieRenewalMiddleware,
    renewed_cookie_token,
)
from api.config import Settings, settings
from api.users import BEARER_TOKEN_LIFETIME, cookie_transport, issue_auth_response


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
    user = SimpleNamespace(id=uuid.uuid4())

    headers = [
        _cookie_header(await issue_auth_response(user, {"is_new_user": False})),  # type: ignore[arg-type]
        _cookie_header(await cookie_transport.get_login_response("token")),
        _cookie_header(await cookie_transport.get_logout_response()),
    ]

    for header in headers:
        assert header.startswith(f"{COOKIE_NAME}=")
        assert "HttpOnly" in header
        assert "SameSite=lax" in header
        assert ("Secure" in header) is secure


@pytest.mark.asyncio
async def test_issue_auth_response_uses_short_cookie_and_long_bearer_token(monkeypatch):
    monkeypatch.setattr(settings, "sentry_environment", "production")
    user = SimpleNamespace(id=uuid.uuid4())

    response = await issue_auth_response(user)  # type: ignore[arg-type]

    bearer = decode_jwt(json.loads(response.body)["access_token"], settings.secret, JWT_AUDIENCE)
    cookie_token = _cookie_header(response).split(";")[0].split("=", 1)[1]
    cookie_claims = decode_jwt(cookie_token, settings.secret, JWT_AUDIENCE)
    now = time.time()
    assert abs(bearer["exp"] - (now + BEARER_TOKEN_LIFETIME)) < 60
    assert abs(cookie_claims["exp"] - (now + COOKIE_MAX_AGE)) < 60
    assert f"Max-Age={COOKIE_MAX_AGE}" in _cookie_header(response)


def _token_issued(seconds_ago: int, lifetime: int = COOKIE_MAX_AGE) -> str:
    # generate_jwt sets exp = now + lifetime, so a shorter lifetime looks like an older token.
    return generate_jwt({"sub": "user-1", "aud": JWT_AUDIENCE}, settings.secret, lifetime - seconds_ago)


def test_fresh_cookie_token_is_not_renewed():
    assert renewed_cookie_token(_token_issued(60)) is None


def test_day_old_cookie_token_is_renewed_with_full_lifetime():
    renewed = renewed_cookie_token(_token_issued(COOKIE_RENEW_AFTER_SECONDS + 60))

    assert renewed is not None
    claims = decode_jwt(renewed, settings.secret, JWT_AUDIENCE)
    assert claims["sub"] == "user-1"
    assert abs(claims["exp"] - (time.time() + COOKIE_MAX_AGE)) < 60


def test_invalid_or_expired_cookie_token_is_not_renewed():
    assert renewed_cookie_token("not-a-jwt") is None
    expired = generate_jwt({"sub": "user-1", "aud": JWT_AUDIENCE}, settings.secret, -10)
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
    client.cookies.set(COOKIE_NAME, old_token)

    ok = client.get("/ok")
    renewed_header = ok.headers.get("set-cookie", "")
    assert renewed_header.startswith(f"{COOKIE_NAME}=")
    assert "Secure" in renewed_header and "HttpOnly" in renewed_header

    client.cookies.set(COOKIE_NAME, old_token)
    assert "set-cookie" not in client.get("/denied").headers


def test_middleware_leaves_logout_and_fresh_cookies_alone():
    client = _renewal_app()
    client.cookies.set(COOKIE_NAME, _token_issued(COOKIE_RENEW_AFTER_SECONDS + 60))

    logout_cookies = client.post("/logout").headers.get_list("set-cookie")
    assert len(logout_cookies) == 1 and "Max-Age=0" in logout_cookies[0]

    client.cookies.set(COOKIE_NAME, _token_issued(60))
    assert "set-cookie" not in client.get("/ok").headers
