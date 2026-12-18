import hashlib
import json
import time
import uuid
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from fastapi import HTTPException, Request
from api.users import VersionedJWTStrategy

from api.config import settings
from api import apple_verify
from api.routes.apple import login as apple_auth
from api.routes.apple.login import AppleLoginRequest, apple_login
from api.services import apple_accounts
from api.services import apple as apple_service

BUNDLE_ID = "com.kulesza.carrot"
ISSUER = "https://appleid.apple.com"
SUB = "001234.abcdef.5678"
EMAIL = "person@example.com"
RAW_NONCE = "raw-nonce-value"


@pytest.fixture(scope="module")
def private_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeSession:
    def __init__(self, users):
        self.users = users
        self.commits = 0

    async def execute(self, stmt):
        params = set(stmt.compile().params.values())
        for user in self.users:
            if user.apple_sub in params or user.email in params:
                return FakeResult(user)
        return FakeResult(None)

    async def commit(self):
        self.commits += 1

    async def rollback(self):
        return None


class FakeUserManager:
    def __init__(self, users):
        self.users = users

    async def create(self, user_create):
        user = SimpleNamespace(
            id=uuid.uuid4(),
            email=user_create.email,
            nickname=user_create.nickname,
            is_verified=user_create.is_verified,
            is_active=True,
            apple_sub=None,
            apple_refresh_token=None,
        )
        self.users.append(user)
        return user


@pytest.fixture
def env(monkeypatch, private_key):
    users = []

    async def claim_email_invitations(session, user):
        return None

    async def write_token(self, user):
        return "access-token"

    monkeypatch.setattr(
        apple_verify._jwks_client,
        "get_signing_key_from_jwt",
        lambda token: SimpleNamespace(key=private_key.public_key()),
    )
    monkeypatch.setattr(apple_accounts, "claim_email_invitations", claim_email_invitations)
    monkeypatch.setattr(VersionedJWTStrategy, "write_token", write_token)
    return SimpleNamespace(users=users, session=FakeSession(users), manager=FakeUserManager(users), key=private_key)


def _token(key, *, aud=BUNDLE_ID, iss=ISSUER, exp_offset=600, nonce=RAW_NONCE, **extra):
    claims = {
        "iss": iss,
        "aud": aud,
        "sub": SUB,
        "iat": int(time.time()),
        "exp": int(time.time()) + exp_offset,
        "nonce": hashlib.sha256(nonce.encode()).hexdigest(),
        **extra,
    }
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "test"})


def _existing_user(**overrides):
    values = dict(
        id=uuid.uuid4(),
        email=EMAIL,
        nickname=None,
        is_active=True,
        apple_sub=None,
        apple_refresh_token=None,
    )
    values.update(overrides)
    return SimpleNamespace(**values)


async def _login(env, token, *, nonce=RAW_NONCE, **kwargs):
    body = AppleLoginRequest(identity_token=token, nonce=nonce, **kwargs)
    return await apple_login(body, Request({'type': 'http', 'headers': []}), env.session, env.manager)


def _payload(response):
    return json.loads(response.body)


@pytest.mark.asyncio
async def test_new_user_is_created(env):
    token = _token(env.key, email=EMAIL, email_verified=True)

    response = await _login(env, token, full_name="Pat Person")

    assert _payload(response) == {"access_token": "access-token", "token_type": "bearer", "is_new_user": True}
    assert response.headers["set-cookie"].startswith("pk_auth=access-token")
    [user] = env.users
    assert user.email == EMAIL
    assert user.apple_sub == SUB
    assert user.nickname == "Pat Person"
    assert user.is_verified is True


@pytest.mark.asyncio
async def test_existing_apple_sub_signs_in_without_email(env):
    env.users.append(_existing_user(apple_sub=SUB))

    response = await _login(env, _token(env.key))

    assert _payload(response)["is_new_user"] is False
    assert len(env.users) == 1


@pytest.mark.asyncio
async def test_links_existing_email_user(env):
    existing = _existing_user()
    env.users.append(existing)

    response = await _login(env, _token(env.key, email="Person@Example.com", email_verified="true"))

    assert _payload(response)["is_new_user"] is False
    assert existing.apple_sub == SUB
    assert len(env.users) == 1


@pytest.mark.asyncio
async def test_private_relay_email_creates_user(env):
    relay = "abc123@privaterelay.appleid.com"
    token = _token(env.key, email=relay, email_verified="true", is_private_email="true")

    response = await _login(env, token)

    assert _payload(response)["is_new_user"] is True
    assert env.users[0].email == relay


@pytest.mark.asyncio
async def test_missing_email_for_unknown_sub(env):
    with pytest.raises(HTTPException) as exc:
        await _login(env, _token(env.key))

    assert exc.value.status_code == 400
    assert exc.value.detail == "APPLE_EMAIL_MISSING"


@pytest.mark.asyncio
async def test_unverified_email_is_treated_as_missing(env):
    with pytest.raises(HTTPException) as exc:
        await _login(env, _token(env.key, email=EMAIL, email_verified="false"))

    assert exc.value.detail == "APPLE_EMAIL_MISSING"


@pytest.mark.asyncio
async def test_inactive_user_rejected(env):
    env.users.append(_existing_user(apple_sub=SUB, is_active=False))

    with pytest.raises(HTTPException) as exc:
        await _login(env, _token(env.key))

    assert exc.value.detail == "LOGIN_BAD_CREDENTIALS"


@pytest.mark.parametrize(
    "token_kwargs",
    [
        {"aud": "com.other.app"},
        {"iss": "https://evil.example.com"},
        {"exp_offset": -60},
    ],
)
@pytest.mark.asyncio
async def test_invalid_claims_rejected(env, token_kwargs):
    token = _token(env.key, email=EMAIL, email_verified=True, **token_kwargs)

    with pytest.raises(HTTPException) as exc:
        await _login(env, token)

    assert exc.value.detail == "APPLE_TOKEN_INVALID"
    assert env.users == []


@pytest.mark.asyncio
async def test_bad_nonce_rejected(env):
    token = _token(env.key, email=EMAIL, email_verified=True)

    with pytest.raises(HTTPException) as exc:
        await _login(env, token, nonce="different-nonce")

    assert exc.value.detail == "APPLE_TOKEN_INVALID"


@pytest.mark.asyncio
async def test_bad_signature_rejected(env):
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)

    with pytest.raises(HTTPException) as exc:
        await _login(env, _token(other_key, email=EMAIL, email_verified=True))

    assert exc.value.detail == "APPLE_TOKEN_INVALID"


@pytest.mark.asyncio
async def test_authorization_code_stores_refresh_token(env, monkeypatch):
    async def exchange(code, client_id=None):
        return f"refresh-for-{code}"

    monkeypatch.setattr(apple_auth, "exchange_authorization_code", exchange)
    token = _token(env.key, email=EMAIL, email_verified=True)

    await _login(env, token, authorization_code="abc")

    assert env.users[0].apple_refresh_token == "refresh-for-abc"


@pytest.mark.asyncio
async def test_revocation_helpers_skipped_when_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "apple_team_id", "")
    monkeypatch.setattr(settings, "apple_key_id", "")
    monkeypatch.setattr(settings, "apple_private_key", "")

    def fail(*args, **kwargs):
        raise AssertionError("HTTP must not be used when Apple revocation is not configured")

    monkeypatch.setattr(apple_service.httpx, "AsyncClient", fail)

    assert await apple_service.exchange_authorization_code("code") is None
    assert await apple_service.revoke_apple_refresh_token("refresh") is None


DEV_BUNDLE_ID = "com.kulesza.carrot.dev"


@pytest.mark.asyncio
async def test_dev_bundle_audience_accepted(env):
    token = _token(env.key, aud=DEV_BUNDLE_ID, email=EMAIL, email_verified=True)

    response = await _login(env, token)

    assert _payload(response)["is_new_user"] is True


@pytest.mark.asyncio
async def test_unknown_audience_still_rejected(env):
    with pytest.raises(HTTPException) as exc:
        await _login(env, _token(env.key, aud="com.kulesza.carrot.other", email=EMAIL, email_verified=True))

    assert exc.value.detail == "APPLE_TOKEN_INVALID"


@pytest.mark.asyncio
async def test_authorization_code_exchange_uses_token_audience(env, monkeypatch):
    seen = []

    async def exchange(code, client_id=None):
        seen.append(client_id)
        return "refresh"

    monkeypatch.setattr(apple_auth, "exchange_authorization_code", exchange)

    await _login(env, _token(env.key, aud=DEV_BUNDLE_ID, email=EMAIL, email_verified=True), authorization_code="abc")

    assert seen == [DEV_BUNDLE_ID]


@pytest.mark.asyncio
async def test_exchange_posts_client_id_and_secret_sub(monkeypatch):
    for name, value in (("apple_team_id", "TEAM"), ("apple_key_id", "KEY")):
        monkeypatch.setattr(settings, name, value)
    ec_key = ec.generate_private_key(ec.SECP256R1())
    pem = ec_key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    monkeypatch.setattr(settings, "apple_private_key", pem)
    posted = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"refresh_token": "rt"}

    class FakeClient:
        def __init__(self, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

        async def post(self, url, data):
            posted.update(data)
            return FakeResponse()

    monkeypatch.setattr(apple_service.httpx, "AsyncClient", FakeClient)

    assert await apple_service.exchange_authorization_code("code", DEV_BUNDLE_ID) == "rt"

    assert posted["client_id"] == DEV_BUNDLE_ID
    secret_claims = jwt.decode(posted["client_secret"], options={"verify_signature": False})
    assert secret_claims["sub"] == DEV_BUNDLE_ID
