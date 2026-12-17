import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Request
from api.users import VersionedJWTStrategy

from api.config import settings
from api import google_nonce
from api import google_verify
from api.routes import google_auth
from api.routes import google_nonce as google_nonce_route
from api.routes.google_auth import GoogleLoginRequest, google_login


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
async def test_token_without_nonce_still_accepted_for_native(monkeypatch):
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
