import hashlib
import json
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Request

from api.auth_cookie import COOKIE_NAME
from api.models import PendingSignup
from api.routes.signup import common as signup_common
from api.routes.signup import request_signup_code as request_signup_code_module
from api.routes.signup import verify_signup_code as verify_signup_code_module
from api.routes.signup.common import RequestSignupCodeRequest, VerifySignupCodeRequest
from api.routes.signup.request_signup_code import request_signup_code
from api.routes.signup.verify_signup_code import verify_signup_code

EMAIL = "new@example.com"


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeSession:
    def __init__(self, store: dict, user):
        self.store = store
        self.user = user

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, stmt):
        if stmt.is_update:
            row = self.store[EMAIL]
            row.attempts += 1
            return FakeResult(row.attempts)
        if stmt.is_delete:
            removed = self.store.pop(EMAIL, None)
            return FakeResult(None if removed is None else 1)
        entity = stmt.column_descriptions[0]["entity"]
        if entity is PendingSignup:
            return FakeResult(self.store.get(EMAIL))
        return FakeResult(self.user)

    def add(self, row):
        row.created_at = row.created_at or datetime.utcnow()
        row.attempts = row.attempts or 0
        self.store[row.email] = row

    async def commit(self):
        return None


@pytest.fixture
def env(monkeypatch):
    state = SimpleNamespace(store={}, user=None, sent=[])

    async def send_verification_code(email, code, language=None):
        state.sent.append((email, code))

    monkeypatch.setattr(request_signup_code_module, "async_session_maker", lambda: FakeSession(state.store, state.user))
    monkeypatch.setattr(verify_signup_code_module, "async_session_maker", lambda: FakeSession(state.store, state.user))
    monkeypatch.setattr(request_signup_code_module, "send_verification_code", send_verification_code)
    return state


def _seed(env, *, created_ago=timedelta(seconds=5), expires_in=timedelta(minutes=10), attempts=0, code="123456"):
    now = datetime.utcnow()
    env.store[EMAIL] = PendingSignup(
        email=EMAIL,
        code_hash=hashlib.sha256(code.encode()).hexdigest(),
        expires_at=now + expires_in,
        attempts=attempts,
        created_at=now - created_ago,
    )


async def _request(resend=False):
    return await request_signup_code(RequestSignupCodeRequest(email=EMAIL, resend=resend))


@pytest.mark.asyncio
async def test_new_code_is_created_and_sent(env):
    assert await _request() == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1
    assert env.sent[0][1] != env.store[EMAIL].code_hash


@pytest.mark.asyncio
async def test_valid_code_is_reused_without_sending(env):
    _seed(env, created_ago=timedelta(minutes=5))
    before = env.store[EMAIL]

    assert await _request() == {"detail": "ok", "code_pending": True}
    assert env.sent == []
    assert env.store[EMAIL] is before


@pytest.mark.asyncio
async def test_expired_code_is_replaced(env):
    _seed(env, created_ago=timedelta(minutes=20), expires_in=-timedelta(minutes=5))

    assert await _request() == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1


@pytest.mark.asyncio
async def test_locked_code_is_replaced(env):
    _seed(env, created_ago=timedelta(minutes=5), attempts=5)

    assert await _request() == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1
    assert env.store[EMAIL].attempts == 0


@pytest.mark.asyncio
async def test_resend_inside_cooldown_sends_nothing(env):
    _seed(env, created_ago=timedelta(seconds=10))

    assert await _request(resend=True) == {"detail": "ok", "code_pending": True}
    assert env.sent == []


@pytest.mark.asyncio
async def test_resend_after_cooldown_replaces_code(env):
    _seed(env, created_ago=timedelta(seconds=90))

    assert await _request(resend=True) == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1
    assert env.store[EMAIL].code_hash == hashlib.sha256(env.sent[0][1].encode()).hexdigest()


@pytest.mark.asyncio
@pytest.mark.parametrize("google_account", [False, True])
async def test_existing_account_is_signed_in_after_code(env, google_account):
    env.user = SimpleNamespace(id=uuid.uuid4(), email=EMAIL, google_account=google_account, is_active=True, token_version=0)

    assert await _request() == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1

    with pytest.raises(HTTPException) as exc:
        await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code="000000"), Request({'type': 'http', 'headers': []}))
    assert exc.value.detail == "SIGNUP_CODE_INVALID"

    response = await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code=env.sent[0][1]), Request({'type': 'http', 'headers': []}))
    body = json.loads(response.body)

    assert body["status"] == "signed_in"
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert COOKIE_NAME in response.headers["set-cookie"]
    assert "token" not in body


@pytest.mark.asyncio
async def test_deactivated_account_is_refused_after_code(env):
    env.user = SimpleNamespace(id=uuid.uuid4(), email=EMAIL, google_account=False, is_active=False, token_version=0)

    assert await _request() == {"detail": "ok", "code_pending": False}

    with pytest.raises(HTTPException) as exc:
        await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code=env.sent[0][1]), Request({'type': 'http', 'headers': []}))
    assert exc.value.detail == "LOGIN_BAD_CREDENTIALS"


@pytest.mark.asyncio
async def test_new_email_gets_signup_token(env):
    await _request()

    result = await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code=env.sent[0][1]), Request({'type': 'http', 'headers': []}))

    assert result["status"] == "signup_required"
    assert signup_common._decode_signup_token(result["token"]) == EMAIL


@pytest.mark.asyncio
async def test_original_code_still_verifies_after_reuse(env):
    await _request()
    code = env.sent[0][1]

    assert await _request() == {"detail": "ok", "code_pending": True}
    assert len(env.sent) == 1

    result = await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code=code), Request({'type': 'http', 'headers': []}))
    assert "token" in result


@pytest.mark.asyncio
async def test_signup_code_is_compared_in_constant_time(env, monkeypatch):
    _seed(env)
    calls = []
    real = signup_common.hmac.compare_digest
    monkeypatch.setattr(signup_common.hmac, "compare_digest", lambda a, b: calls.append(1) or real(a, b))

    with pytest.raises(HTTPException):
        await signup_common._check_code(FakeSession(env.store, None), EMAIL, "000000")  # type: ignore[arg-type]

    assert calls
