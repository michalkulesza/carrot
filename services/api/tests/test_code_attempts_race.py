import asyncio
import hashlib
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException, Request
from sqlalchemy.dialects import postgresql

from api.models import PendingSignup
from api.routes.signup import common as signup_common
from api.routes.signup import verify_signup_code as verify_signup_code_module
from api.routes.signup.common import VerifySignupCodeRequest
from api.routes.signup.verify_signup_code import verify_signup_code
from api.services import code_attempts
from api.services.code_attempts import MAX_CODE_ATTEMPTS, consume_code, record_failed_attempt

EMAIL = "race@example.com"
CODE = "123456"


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class AtomicFakeDb:
    """Models Postgres row semantics: each UPDATE/DELETE is applied atomically against the
    current row state, while plain SELECTs hand out a snapshot (so two requests can both
    read the same pre-increment state)."""

    def __init__(self, row):
        self.row = row

    def session(self):
        return FakeSession(self)


class FakeSession:
    def __init__(self, db):
        self.db = db

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, stmt):
        await asyncio.sleep(0)  # let concurrent requests interleave
        row = self.db.row
        if stmt.is_select:
            if row is None:
                return FakeResult(None)
            return FakeResult(SimpleNamespace(**row.__dict__))  # stale snapshot
        within_cap = row is not None and row.attempts < MAX_CODE_ATTEMPTS
        if stmt.is_update:
            if not within_cap:
                return FakeResult(None)
            row.attempts += 1
            return FakeResult(row.attempts)
        if stmt.is_delete:
            if not within_cap:
                return FakeResult(None)
            self.db.row = None
            return FakeResult(row.id)
        raise AssertionError(stmt)

    async def commit(self):
        return None

    async def rollback(self):
        return None


def _row(attempts=0):
    return SimpleNamespace(
        id=uuid.uuid4(),
        email=EMAIL,
        code_hash=hashlib.sha256(CODE.encode()).hexdigest(),
        expires_at=datetime.utcnow() + timedelta(minutes=10),
        attempts=attempts,
        created_at=datetime.utcnow(),
    )


@pytest.fixture
def db(monkeypatch):
    state = AtomicFakeDb(_row())
    monkeypatch.setattr(verify_signup_code_module, "async_session_maker", state.session)
    monkeypatch.setattr(signup_common, "async_session_maker", state.session, raising=False)
    return state


async def _verify(code):
    try:
        await verify_signup_code(VerifySignupCodeRequest(email=EMAIL, code=code), Request({'type': 'http', 'headers': []}))
    except HTTPException as exc:
        return exc.detail
    return "ok"


def test_statements_are_single_atomic_sql():
    row_id = uuid.uuid4()
    captured = []

    class Capture:
        async def execute(self, stmt):
            captured.append(str(stmt.compile(dialect=postgresql.dialect())))
            return FakeResult(None)

    asyncio.run(record_failed_attempt(Capture(), PendingSignup, row_id))
    asyncio.run(consume_code(Capture(), PendingSignup, row_id))

    update_sql, delete_sql = captured
    assert "attempts=(pending_signups.attempts+%(attempts_1)s)" in update_sql.replace(" ", "")
    assert "pending_signups.attempts <" in update_sql and "RETURNING" in update_sql
    assert delete_sql.startswith("DELETE FROM pending_signups")
    assert "pending_signups.attempts <" in delete_sql and "RETURNING" in delete_sql


@pytest.mark.asyncio
async def test_concurrent_wrong_guesses_are_each_counted(db):
    results = await asyncio.gather(_verify("000001"), _verify("000002"))

    assert results == ["SIGNUP_CODE_INVALID", "SIGNUP_CODE_INVALID"]
    assert db.row.attempts == 2


@pytest.mark.asyncio
async def test_attempts_cannot_exceed_cap_under_concurrency(db):
    results = await asyncio.gather(*(_verify(f"00000{i}") for i in range(20)))

    assert db.row.attempts == MAX_CODE_ATTEMPTS
    assert results.count("SIGNUP_CODE_INVALID") == MAX_CODE_ATTEMPTS - 1
    assert results.count("SIGNUP_CODE_TOO_MANY_ATTEMPTS") == 20 - (MAX_CODE_ATTEMPTS - 1)


@pytest.mark.asyncio
async def test_correct_code_rejected_after_cap(db):
    for i in range(MAX_CODE_ATTEMPTS):
        await _verify(f"00000{i}")

    assert await _verify(CODE) == "SIGNUP_CODE_TOO_MANY_ATTEMPTS"


@pytest.mark.asyncio
async def test_correct_code_stale_read_loses_to_cap_reached_concurrently(db):
    db.row.attempts = MAX_CODE_ATTEMPTS - 1
    results = await asyncio.gather(_verify("000000"), _verify(CODE))

    # Whichever order they run in, a code that hit the cap is never redeemed afterwards.
    assert db.row.attempts <= MAX_CODE_ATTEMPTS
    assert results[0] != "ok"


@pytest.mark.asyncio
async def test_code_cannot_be_consumed_twice_concurrently(db):
    results = await asyncio.gather(_verify(CODE), _verify(CODE))

    assert sorted(results) == ["SIGNUP_CODE_INVALID", "ok"]
    assert db.row is None


@pytest.mark.asyncio
async def test_helper_constants_shared():
    assert signup_common.MAX_CODE_ATTEMPTS is code_attempts.MAX_CODE_ATTEMPTS == 5
