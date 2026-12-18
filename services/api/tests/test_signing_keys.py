import hashlib
import hmac
import time
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import jwt
import pytest
from fastapi import HTTPException
from fastapi_users.jwt import decode_jwt, generate_jwt

from api import google_nonce, signing_keys
from api.auth_cookie import COOKIE_MAX_AGE, JWT_AUDIENCE, decode_session_token, renewed_cookie_token
from api.bearer_session import renewed_bearer_token
from api.config import settings
from api.routes.proxy import _signature
from api.routes.signup.common import _decode_signup_token, _encode_signup_token
from api.signing_keys import SESSION, SIGNUP, derive_key
from api.users import (
    BEARER_TOKEN_LIFETIME,
    get_cookie_jwt_strategy,
    get_jwt_strategy,
    issue_auth_response,
)

DAY = 24 * 3600
PURPOSES = [
    signing_keys.SESSION,
    signing_keys.SIGNUP,
    signing_keys.IMAGE_PROXY,
    signing_keys.GOOGLE_NONCE,
    signing_keys.PASSWORD_RESET,
    signing_keys.EMAIL_VERIFICATION,
]


class _Manager:
    def __init__(self, user):
        self.user = user

    def parse_id(self, value):
        return uuid.UUID(value)

    async def get(self, user_id):
        return self.user


def _user(version: int = 0):
    return SimpleNamespace(id=uuid.uuid4(), token_version=version, is_active=True)


def _session_token(user, key: str, *, age: float = 0, lifetime: int = BEARER_TOKEN_LIFETIME, kind: str = "bearer"):
    claims = {
        "sub": str(user.id),
        "aud": JWT_AUDIENCE,
        "tv": user.token_version,
        "auth_time": int(time.time() - age),
        "kind": kind,
    }
    return generate_jwt(claims, key, int(lifetime - age))


def _request():
    return SimpleNamespace(headers={})


def test_purpose_keys_differ_from_each_other_and_from_the_secret():
    keys = [derive_key(purpose) for purpose in PURPOSES]

    assert len(set(keys)) == len(PURPOSES)
    assert settings.secret not in keys


def test_purpose_keys_change_with_the_secret(monkeypatch):
    before = {purpose: derive_key(purpose) for purpose in PURPOSES}
    monkeypatch.setattr(settings, "secret", settings.secret + "-rotated")

    assert all(derive_key(purpose) != before[purpose] for purpose in PURPOSES)


@pytest.mark.asyncio
async def test_new_tokens_verify_with_the_session_key_and_not_the_raw_secret():
    user = _user()
    response = await issue_auth_response(user, _request())  # type: ignore[arg-type]
    bearer = (await get_jwt_strategy().write_token(user))
    cookie = (await get_cookie_jwt_strategy().write_token(user))

    for token in (bearer, cookie):
        assert decode_jwt(token, derive_key(SESSION), JWT_AUDIENCE)["sub"] == str(user.id)
        with pytest.raises(jwt.InvalidSignatureError):
            decode_jwt(token, settings.secret, JWT_AUDIENCE)
    assert response.headers.getlist("set-cookie")


@pytest.mark.asyncio
async def test_raw_secret_session_token_is_still_accepted_by_the_strategies():
    user = _user()
    token = _session_token(user, settings.secret)

    assert await get_jwt_strategy().read_token(token, _Manager(user)) is user
    assert await get_cookie_jwt_strategy().read_token(token, _Manager(user)) is user


def test_raw_secret_cookie_token_is_renewed_with_the_session_key():
    user = _user()
    old = _session_token(user, settings.secret, age=2 * DAY, lifetime=COOKIE_MAX_AGE, kind="cookie")

    renewed = renewed_cookie_token(old)

    assert renewed is not None
    assert decode_jwt(renewed, derive_key(SESSION), JWT_AUDIENCE)["sub"] == str(user.id)
    with pytest.raises(jwt.InvalidSignatureError):
        decode_jwt(renewed, settings.secret, JWT_AUDIENCE)


def test_raw_secret_bearer_token_is_renewed_with_the_session_key():
    user = _user()
    old = _session_token(user, settings.secret, age=2 * DAY)

    renewed = renewed_bearer_token(old)

    assert renewed is not None
    assert decode_jwt(renewed, derive_key(SESSION), JWT_AUDIENCE)["sub"] == str(user.id)
    with pytest.raises(jwt.InvalidSignatureError):
        decode_jwt(renewed, settings.secret, JWT_AUDIENCE)


@pytest.mark.asyncio
async def test_expired_unrelated_and_signup_keyed_session_tokens_are_rejected():
    user = _user()
    tokens = [
        _session_token(user, derive_key(SESSION), age=2 * DAY, lifetime=DAY),
        _session_token(user, settings.secret, age=2 * DAY, lifetime=DAY),
        _session_token(user, "unrelated-key"),
        _session_token(user, derive_key(SIGNUP)),
    ]

    for token in tokens:
        assert await get_jwt_strategy().read_token(token, _Manager(user)) is None
        assert await get_cookie_jwt_strategy().read_token(token, _Manager(user)) is None
        assert renewed_bearer_token(token) is None
        assert renewed_cookie_token(token) is None
        with pytest.raises(jwt.PyJWTError):
            decode_session_token(token)


def test_signup_token_signed_with_the_raw_secret_is_rejected():
    payload = {"email": "a@b.co", "purpose": "signup", "exp": datetime.now(timezone.utc) + timedelta(hours=1)}

    assert _decode_signup_token(_encode_signup_token("a@b.co")) == "a@b.co"
    with pytest.raises(HTTPException):
        _decode_signup_token(jwt.encode(payload, settings.secret, algorithm="HS256"))


def test_proxy_signature_made_with_the_raw_secret_is_rejected():
    url, expires = "https://example.com/a.jpg", int(time.time()) + 60
    message = f"image-proxy:{expires}:{url}".encode()
    raw = hmac.new(settings.secret.encode(), message, hashlib.sha256).hexdigest()

    assert _signature(url, expires) != raw


def test_nonce_signature_made_with_the_raw_secret_is_rejected():
    now = time.time()
    payload = f"nonce.{int(now) + 60}"
    raw = hmac.new(settings.secret.encode(), payload.encode(), hashlib.sha256).hexdigest()

    assert google_nonce.nonce_from_cookie(google_nonce.cookie_value("nonce", now), now) == "nonce"
    assert google_nonce.nonce_from_cookie(f"{payload}.{raw}", now) is None
