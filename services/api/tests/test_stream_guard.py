from uuid import uuid4

import pytest
from fastapi import HTTPException

from api import stream_guard
from api.stream_guard import MAX_STREAMS_PER_USER, StreamGuard, kick_user


@pytest.fixture(autouse=True)
def _clean_registry():
    stream_guard._active.clear()
    yield
    stream_guard._active.clear()


def _patch_auth(monkeypatch, result: bool, calls: list | None = None):
    async def fake(user_id, household_id, token_version=None):
        if calls is not None:
            calls.append((user_id, household_id))
        return result

    monkeypatch.setattr(stream_guard, "still_authorized", fake)


@pytest.mark.asyncio
async def test_no_recheck_before_interval(monkeypatch) -> None:
    calls: list = []
    _patch_auth(monkeypatch, False, calls)
    guard = StreamGuard.acquire(uuid4(), uuid4())

    assert await guard.should_close() is False
    assert calls == []


@pytest.mark.asyncio
async def test_recheck_after_interval_closes_when_no_longer_authorized(monkeypatch) -> None:
    _patch_auth(monkeypatch, False)
    guard = StreamGuard.acquire(uuid4(), uuid4())
    guard._last_check -= stream_guard.STREAM_RECHECK_SECONDS + 1

    assert await guard.should_close() is True


@pytest.mark.asyncio
async def test_recheck_keeps_stream_open_while_authorized(monkeypatch) -> None:
    calls: list = []
    _patch_auth(monkeypatch, True, calls)
    guard = StreamGuard.acquire(uuid4(), uuid4())
    guard._last_check -= stream_guard.STREAM_RECHECK_SECONDS + 1

    assert await guard.should_close() is False
    assert await guard.should_close() is False  # interval restarted: no second query
    assert len(calls) == 1


def test_cap_per_user_and_release() -> None:
    user_id = uuid4()
    guards = [StreamGuard.acquire(user_id, uuid4()) for _ in range(MAX_STREAMS_PER_USER)]
    with pytest.raises(HTTPException) as exc:
        StreamGuard.acquire(user_id, uuid4())
    assert exc.value.status_code == 429
    StreamGuard.acquire(uuid4(), uuid4())  # other users unaffected

    guards[0].release()
    guards[0].release()  # idempotent
    StreamGuard.acquire(user_id, uuid4())


@pytest.mark.asyncio
async def test_kick_user_scoped_to_household() -> None:
    user_id, household_a, household_b = uuid4(), uuid4(), uuid4()
    in_a = StreamGuard.acquire(user_id, household_a)
    in_b = StreamGuard.acquire(user_id, household_b)

    assert kick_user(user_id, household_a) == 1
    assert await in_a.should_close() is True
    assert await in_b.should_close() is False

    assert kick_user(user_id) == 2
    assert await in_b.should_close() is True


@pytest.mark.asyncio
async def test_recheck_passes_token_version_and_closes_when_revoked(monkeypatch) -> None:
    seen: list = []

    async def fake(user_id, household_id, token_version=None):
        seen.append(token_version)
        return token_version == 4

    monkeypatch.setattr(stream_guard, "still_authorized", fake)
    guard = StreamGuard.acquire(uuid4(), uuid4(), 3)
    guard._last_check -= stream_guard.STREAM_RECHECK_SECONDS + 1

    assert await guard.should_close() is True
    assert seen == [3]
