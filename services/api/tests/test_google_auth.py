import json
import logging
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from api.users import VersionedJWTStrategy, current_active_user

from api.config import settings
from api import google_nonce
from api import google_verify
from api.database import get_async_session
from api.routes import google_auth
from api.routes import google_nonce as google_nonce_route
from api.routes.google_auth import GoogleLoginRequest, google_login
from api.routes.users import connect_google


class FakeResult:
    def scalar_one_or_none(self):
        return SimpleNamespace(id=1, email="p@example.com", google_disconnected=False)


class FakeSession:
    async def execute(self, stmt):
        return FakeResult()


def _patch(monkeypatch, idinfo):
    monkeypatch.setattr(google_verify.google_id_token, "verify_oauth2_token", lambda token, req: idinfo)

    async def write_token(self, user):
        return "access-token"

    monkeypatch.setattr(VersionedJWTStrategy, "write_token", write_token)


def _idinfo(aud):
    return {"aud": aud, "iss": "accounts.google.com", "email": "p@example.com", "email_verified": True}


async def _login():
    return await google_login(GoogleLoginRequest(id_token="t"), Request({'type': 'http', 'headers': []}), FakeSession(), None)


@pytest.mark.asyncio
async def test_dev_ios_client_id_accepted(monkeypatch):
    monkeypatch.setattr(settings, "google_ios_dev_client_id", "dev-id")
    _patch(monkeypatch, _idinfo("dev-id"))

    response = await _login()

    assert response.status_code == 200


@pytest.mark.asyncio
@pytest.mark.parametrize("aud", ["", None, "unknown"])
async def test_empty_or_unknown_aud_rejected(monkeypatch, aud):
    for name in ("google_ios_client_id", "google_ios_dev_client_id", "google_android_client_id", "google_web_client_id"):
        monkeypatch.setattr(settings, name, "")
    _patch(monkeypatch, _idinfo(aud))

    with pytest.raises(HTTPException) as exc:
        await _login()

    assert exc.value.detail == "GOOGLE_TOKEN_INVALID"


# --- web nonce -------------------------------------------------------------------------------


def _nonce_idinfo(nonce):
    return {**_idinfo("web-id"), "nonce": nonce}


async def _login_with_cookie(cookie):
    return await google_login(GoogleLoginRequest(id_token="t"), Request({'type': 'http', 'headers': []}), FakeSession(), None, cookie)


def _setup_web(monkeypatch, nonce):
    monkeypatch.setattr(settings, "google_web_client_id", "web-id")
    _patch(monkeypatch, _nonce_idinfo(nonce))


@pytest.mark.asyncio
async def test_valid_nonce_accepted_and_cookie_cleared(monkeypatch):
    nonce = google_nonce.new_nonce()
    _setup_web(monkeypatch, nonce)

    response = await _login_with_cookie(google_nonce.cookie_value(nonce))

    assert response.status_code == 200
    assert any(google_nonce.COOKIE_NAME in h.decode() and "Max-Age=0" in h.decode() for _, h in response.raw_headers)


@pytest.mark.asyncio
async def test_token_nonce_without_cookie_rejected(monkeypatch):
    _setup_web(monkeypatch, google_nonce.new_nonce())

    with pytest.raises(HTTPException) as exc:
        await _login_with_cookie(None)

    assert exc.value.detail == "GOOGLE_TOKEN_INVALID"


@pytest.mark.asyncio
async def test_mismatched_nonce_rejected(monkeypatch):
    _setup_web(monkeypatch, google_nonce.new_nonce())

    with pytest.raises(HTTPException):
        await _login_with_cookie(google_nonce.cookie_value(google_nonce.new_nonce()))


@pytest.mark.asyncio
async def test_tampered_or_expired_cookie_rejected(monkeypatch):
    nonce = google_nonce.new_nonce()
    _setup_web(monkeypatch, nonce)

    with pytest.raises(HTTPException):
        await _login_with_cookie(google_nonce.cookie_value(nonce) + "x")
    with pytest.raises(HTTPException):
        await _login_with_cookie(google_nonce.cookie_value(nonce, now=0))


@pytest.mark.asyncio
async def test_reused_nonce_rejected(monkeypatch):
    nonce = google_nonce.new_nonce()
    _setup_web(monkeypatch, nonce)
    cookie = google_nonce.cookie_value(nonce)

    assert (await _login_with_cookie(cookie)).status_code == 200
    with pytest.raises(HTTPException):
        await _login_with_cookie(cookie)


@pytest.mark.asyncio
async def test_web_token_without_nonce_still_accepted(monkeypatch):
    monkeypatch.setattr(settings, "google_web_client_id", "web-id")
    _patch(monkeypatch, _idinfo("web-id"))

    assert (await _login_with_cookie(None)).status_code == 200


@pytest.mark.asyncio
async def test_nonce_endpoint_sets_signed_cookie():
    response = await google_nonce_route.google_nonce()

    body = json.loads(response.body)
    cookie = next(h.decode() for k, h in response.raw_headers if k == b"set-cookie")
    value = cookie.split(";")[0].split("=", 1)[1]
    assert google_nonce.nonce_from_cookie(value) == body["nonce"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie


@pytest.mark.asyncio
async def test_disconnected_account_cannot_sign_in_with_google(monkeypatch):
    monkeypatch.setattr(settings, "google_web_client_id", "web-id")
    _patch(monkeypatch, _idinfo("web-id"))

    class DisconnectedResult:
        def scalar_one_or_none(self):
            return SimpleNamespace(id=1, email="p@example.com", google_disconnected=True)

    class DisconnectedSession:
        async def execute(self, stmt):
            return DisconnectedResult()

    with pytest.raises(HTTPException) as exc:
        await google_login(GoogleLoginRequest(id_token="t"), Request({"type": "http", "headers": []}), DisconnectedSession(), None)  # type: ignore[arg-type]

    assert exc.value.status_code == 403
    assert exc.value.detail == "GOOGLE_DISCONNECTED"


@pytest.mark.asyncio
async def test_never_linked_account_still_signs_in_with_google(monkeypatch):
    monkeypatch.setattr(settings, "google_web_client_id", "web-id")
    _patch(monkeypatch, _idinfo("web-id"))

    response = await _login()

    assert response.status_code == 200


# --- native clients --------------------------------------------------------------------------

_CLIENT_IDS = {
    "google_ios_client_id": "ios-id",
    "google_ios_dev_client_id": "ios-dev-id",
    "google_android_client_id": "android-id",
    "google_web_client_id": "web-id",
}


@pytest.fixture
def client_ids(monkeypatch):
    for name, value in _CLIENT_IDS.items():
        monkeypatch.setattr(settings, name, value)


def _claims(azp, aud="web-id", **extra):
    return {**_idinfo(aud), "azp": azp, **extra}


async def _rejection(cookie=None):
    with pytest.raises(HTTPException) as exc:
        await _login_with_cookie(cookie)
    assert (exc.value.status_code, exc.value.detail) == (400, "GOOGLE_TOKEN_INVALID")


@pytest.mark.asyncio
@pytest.mark.parametrize("azp", ["ios-id", "ios-dev-id", "android-id"])
@pytest.mark.parametrize("aud", ["own", "web-id"])
@pytest.mark.parametrize("nonce", [{"nonce": "made-by-the-sdk"}, {}])
async def test_native_token_needs_no_cookie(monkeypatch, client_ids, azp, aud, nonce):
    _patch(monkeypatch, _claims(azp, azp if aud == "own" else aud, **nonce))

    response = await _login_with_cookie(None)

    assert response.status_code == 200
    assert not any(google_nonce.COOKIE_NAME in h.decode() for _, h in response.raw_headers)


@pytest.mark.asyncio
async def test_web_azp_still_needs_a_matching_unused_cookie(monkeypatch, client_ids):
    nonce = google_nonce.new_nonce()
    _patch(monkeypatch, _claims("web-id", nonce=nonce))
    cookie = google_nonce.cookie_value(nonce)

    await _rejection(None)
    await _rejection(google_nonce.cookie_value(google_nonce.new_nonce()))
    assert (await _login_with_cookie(cookie)).status_code == 200
    await _rejection(cookie)


@pytest.mark.asyncio
async def test_web_azp_needs_the_cookie_whatever_the_audience(monkeypatch, client_ids):
    _patch(monkeypatch, _claims("web-id", "ios-id", nonce=google_nonce.new_nonce()))

    await _rejection(None)


@pytest.mark.asyncio
@pytest.mark.parametrize("azp", ["someone-elses-id", "", None])
async def test_unknown_azp_rejected(monkeypatch, client_ids, azp):
    _patch(monkeypatch, _claims(azp))

    await _rejection()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "claims, cookie, reason",
    [
        ({"aud": "secret-aud"}, None, "unknown_audience"),
        ({"azp": "secret-azp"}, None, "unknown_authorized_party"),
        ({"iss": "secret-iss"}, None, "unknown_issuer"),
        ({"email_verified": False}, None, "email_not_verified"),
        ({}, None, "nonce_cookie_missing_or_invalid"),
        ({}, google_nonce.cookie_value("secret-other"), "nonce_mismatch"),
    ],
)
async def test_rejection_reason_logged_without_personal_data(monkeypatch, client_ids, caplog, claims, cookie, reason):
    _patch(monkeypatch, {**_claims("web-id", nonce="secret-nonce", sub="secret-sub"), **claims})

    with caplog.at_level(logging.DEBUG, logger="api.google_verify"):
        await _rejection(cookie)

    assert [r.getMessage() for r in caplog.records if r.name == "api.google_verify"] == [f"Google token rejected: {reason}"]
    assert "secret" not in caplog.text and "example.com" not in caplog.text


@pytest.mark.asyncio
async def test_reused_nonce_reason_logged(monkeypatch, client_ids, caplog):
    nonce = google_nonce.new_nonce()
    _patch(monkeypatch, _claims("web-id", nonce=nonce))
    google_nonce.consume_nonce(nonce)

    await _rejection(google_nonce.cookie_value(nonce))

    assert "Google token rejected: nonce_reused" in caplog.text
    assert nonce not in caplog.text


@pytest.mark.asyncio
async def test_library_error_message_is_not_logged(monkeypatch, caplog):
    def fail(token, req):
        raise ValueError(f"bad token {token} for p@example.com")

    monkeypatch.setattr(google_verify.google_id_token, "verify_oauth2_token", fail)

    await _rejection()

    assert "Google token rejected: verification_failed:ValueError" in caplog.text
    assert "example.com" not in caplog.text


# --- through HTTP, so the browser's cookie path rules apply -------------------------------------


@pytest.fixture
def http_client(client_ids):
    user = SimpleNamespace(
        id="6f1c1f0e-0000-4000-8000-000000000001", email="p@example.com", google_account=False, google_disconnected=False,
        is_active=True, is_superuser=False, is_verified=True, nickname=None, active_household_id=None,
        has_password=True, password_changed_at=None,
    )

    class Session(FakeSession):
        def add(self, obj):
            pass

        async def commit(self):
            pass

    app = FastAPI()
    app.include_router(google_nonce_route.router, prefix="/api/auth")
    app.include_router(google_auth.router, prefix="/api/auth")
    app.include_router(connect_google.router, prefix="/api/users")
    app.dependency_overrides[get_async_session] = Session
    app.dependency_overrides[google_auth.get_user_manager] = lambda: None
    app.dependency_overrides[current_active_user] = lambda: user
    with TestClient(app, base_url="https://testserver") as client:
        yield client


@pytest.mark.parametrize("path", ["/api/auth/google", "/api/users/me/google/connect"])
def test_web_nonce_cookie_reaches_sign_in_and_connect(monkeypatch, http_client, path):
    nonce = http_client.get("/api/auth/google/nonce").json()["nonce"]
    _patch(monkeypatch, _claims("web-id", nonce=nonce))

    assert http_client.post(path, json={"id_token": "t"}).status_code == 200
    assert google_nonce.COOKIE_NAME not in http_client.cookies
    assert http_client.post(path, json={"id_token": "t"}).status_code == 400


@pytest.mark.parametrize("path", ["/api/auth/google", "/api/users/me/google/connect"])
def test_ios_token_works_for_sign_in_and_connect(monkeypatch, http_client, path):
    _patch(monkeypatch, _claims("ios-id", nonce="made-by-the-sdk"))

    assert http_client.post(path, json={"id_token": "t"}).status_code == 200
