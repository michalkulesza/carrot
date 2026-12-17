import hashlib
import json
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Request

from api.auth_cookie import COOKIE_NAME
from api.models import InvitationStatus, PendingSignup
from api.routes.signup import common as signup_common
from api.routes.signup import complete_signup as complete_signup_module
from api.routes.signup import request_email_code as request_email_code_module
from api.routes.signup import verify_email_code as verify_email_code_module
from api.routes.signup.common import RequestSignupCodeRequest, VerifySignupCodeRequest
from api.routes.signup.complete_signup import CompleteSignupRequest, complete_signup
from api.routes.signup.request_email_code import request_email_code
from api.routes.signup.signup_invitations import SignupInvitationsRequest, signup_invitations
from api.routes.signup.verify_email_code import verify_email_code

EMAIL = "person@example.com"
CODE = "123456"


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

    monkeypatch.setattr(request_email_code_module, "async_session_maker", lambda: FakeSession(state.store, state.user))
    monkeypatch.setattr(verify_email_code_module, "async_session_maker", lambda: FakeSession(state.store, state.user))
    monkeypatch.setattr(request_email_code_module, "send_verification_code", send_verification_code)
    return state


def _user(*, google_account=False, is_active=True):
    return SimpleNamespace(
        id=uuid.uuid4(), email=EMAIL, google_account=google_account, is_active=is_active, token_version=0
    )


def _seed(env, *, attempts=0):
    now = datetime.utcnow()
    env.store[EMAIL] = PendingSignup(
        email=EMAIL,
        code_hash=hashlib.sha256(CODE.encode()).hexdigest(),
        expires_at=now + timedelta(minutes=10),
        attempts=attempts,
        created_at=now - timedelta(minutes=1),
    )


async def _verify(code=CODE):
    return await verify_email_code(VerifySignupCodeRequest(email=EMAIL, code=code), Request({'type': 'http', 'headers': []}))


@pytest.mark.asyncio
async def test_request_for_new_email_sends_code(env):
    result = await request_email_code(RequestSignupCodeRequest(email=EMAIL))

    assert result == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1


@pytest.mark.asyncio
async def test_request_for_existing_user_sends_code(env):
    env.user = _user()

    result = await request_email_code(RequestSignupCodeRequest(email=EMAIL))

    assert result == {"detail": "ok", "code_pending": False}
    assert len(env.sent) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("user", [None, "active", "google", "inactive"])
async def test_request_response_does_not_reveal_account(env, user):
    """Same answer for unknown, active, Google and deactivated accounts (no enumeration);
    a deactivated account is only refused after the code is entered."""
    env.user = {
        None: None,
        "active": _user(),
        "google": _user(google_account=True),
        "inactive": _user(is_active=False),
    }[user]

    first = await request_email_code(RequestSignupCodeRequest(email=EMAIL))
    again = await request_email_code(RequestSignupCodeRequest(email=EMAIL))

    assert first == {"detail": "ok", "code_pending": False}
    assert again == {"detail": "ok", "code_pending": True}
    assert len(env.sent) == 1


@pytest.mark.asyncio
async def test_new_email_gets_signup_token_and_consumes_pending_row(env):
    _seed(env)

    response = await _verify()
    body = json.loads(response.body)

    assert body["status"] == "signup_required"
    assert signup_common._decode_signup_token(body["token"]) == EMAIL
    assert EMAIL not in env.store


@pytest.mark.asyncio
@pytest.mark.parametrize("google_account", [False, True])
async def test_existing_user_signs_in_with_code(env, google_account):
    env.user = _user(google_account=google_account)
    _seed(env)

    response = await _verify()
    body = json.loads(response.body)

    assert body["status"] == "signed_in"
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert COOKIE_NAME in response.headers["set-cookie"]
    assert EMAIL not in env.store


@pytest.mark.asyncio
async def test_inactive_user_cannot_sign_in(env):
    env.user = _user(is_active=False)
    _seed(env)

    with pytest.raises(HTTPException) as exc:
        await _verify()

    assert exc.value.detail == "LOGIN_BAD_CREDENTIALS"


@pytest.mark.asyncio
async def test_wrong_code_increments_attempts(env):
    _seed(env)

    with pytest.raises(HTTPException) as exc:
        await _verify("000000")

    assert exc.value.detail == "SIGNUP_CODE_INVALID"
    assert env.store[EMAIL].attempts == 1


@pytest.mark.asyncio
async def test_fifth_wrong_code_locks_out(env):
    _seed(env, attempts=4)

    with pytest.raises(HTTPException) as exc:
        await _verify("000000")

    assert exc.value.detail == "SIGNUP_CODE_TOO_MANY_ATTEMPTS"

    with pytest.raises(HTTPException) as exc:
        await _verify()

    assert exc.value.detail == "SIGNUP_CODE_TOO_MANY_ATTEMPTS"


@pytest.mark.asyncio
async def test_complete_signup_without_password_generates_one():
    created = []

    class FakeUserManager:
        async def create(self, user_create):
            created.append(user_create)
            return _user()

    class FakeDbSession:
        async def execute(self, stmt):
            return FakeResult(None)

        async def commit(self):
            return None

    async def claim(session, user):
        return None

    complete_signup_module.claim_email_invitations, original = claim, complete_signup_module.claim_email_invitations
    try:
        response = await complete_signup(
            CompleteSignupRequest(token=signup_common._encode_signup_token(EMAIL)),
            request=Request({'type': 'http', 'headers': []}),
            session=FakeDbSession(),
            user_manager=FakeUserManager(),
        )
    finally:
        complete_signup_module.claim_email_invitations = original

    assert json.loads(response.body)["access_token"]
    assert len(created[0].password) >= 32


class FakeInvitationRows:
    def __init__(self, rows):
        self.rows = rows

    def all(self):
        return self.rows


class InvitationSession:
    def __init__(self, rows):
        self.rows = rows
        self.statements = []

    async def execute(self, stmt):
        self.statements.append(stmt)
        return FakeInvitationRows(self.rows)


def _invitation_row():
    invitation = SimpleNamespace(
        id=uuid.uuid4(), household_id=uuid.uuid4(), created_at=datetime.utcnow()
    )
    household = SimpleNamespace(name="Home")
    inviter = SimpleNamespace(email="host@example.com", nickname="Host")
    return invitation, household, inviter


@pytest.mark.asyncio
async def test_signup_invitations_returns_invitation_out_shape():
    row = _invitation_row()
    session = InvitationSession([row])

    result = await signup_invitations(
        SignupInvitationsRequest(token=signup_common._encode_signup_token(EMAIL)), session
    )

    assert len(result) == 1
    assert result[0].id == row[0].id
    assert result[0].household_name == "Home"
    assert result[0].invited_by_email == "host@example.com"
    assert result[0].invited_by_nickname == "Host"


@pytest.mark.asyncio
async def test_signup_invitations_query_filters_to_unclaimed_pending_for_email():
    session = InvitationSession([])

    await signup_invitations(
        SignupInvitationsRequest(token=signup_common._encode_signup_token(EMAIL)), session
    )

    compiled = session.statements[0].compile()
    sql = str(compiled)

    assert EMAIL in compiled.params.values()
    assert "household_invitations.invited_email = " in sql
    assert "household_invitations.status = " in sql
    assert "household_invitations.invited_user_id IS NULL" in sql
    assert InvitationStatus.PENDING in compiled.params.values()


@pytest.mark.asyncio
async def test_signup_invitations_rejects_bad_token():
    session = InvitationSession([_invitation_row()])

    with pytest.raises(HTTPException) as exc:
        await signup_invitations(SignupInvitationsRequest(token="nope"), session)

    assert exc.value.detail == "SIGNUP_TOKEN_INVALID"
    assert session.statements == []
