from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi_users.authentication import JWTStrategy

from api.config import settings
from api.routes import google_auth
from api.routes.google_auth import GoogleLoginRequest, google_login


class FakeResult:
    def scalar_one_or_none(self):
        return SimpleNamespace(id=1, email="p@example.com")


class FakeSession:
    async def execute(self, stmt):
        return FakeResult()


def _patch(monkeypatch, idinfo):
    monkeypatch.setattr(google_auth.google_id_token, "verify_oauth2_token", lambda token, req: idinfo)

    async def write_token(self, user):
        return "access-token"

    monkeypatch.setattr(JWTStrategy, "write_token", write_token)


def _idinfo(aud):
    return {"aud": aud, "iss": "accounts.google.com", "email": "p@example.com", "email_verified": True}


async def _login():
    return await google_login(GoogleLoginRequest(id_token="t"), FakeSession(), None)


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
