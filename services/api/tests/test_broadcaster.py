import asyncio
import uuid

import pytest

from api import broadcaster as broadcaster_module
from api.broadcaster import Broadcaster

SCOPE = "test-scope"


@pytest.fixture(autouse=True)
def tiny_ttl(monkeypatch) -> None:
    monkeypatch.setattr(broadcaster_module, "PRESENCE_TTL_SECONDS", 0.1)
    monkeypatch.setattr(broadcaster_module, "EXPIRY_GRACE_SECONDS", 0.05)


@pytest.mark.asyncio
async def test_expired_presence_is_published_to_subscribers() -> None:
    b = Broadcaster()
    queue = await b.subscribe(SCOPE)
    b.set_presence(SCOPE, uuid.uuid4(), "Ann", uuid.uuid4())

    event = await asyncio.wait_for(queue.get(), timeout=1)

    assert event == {"type": "presence", "users": []}


@pytest.mark.asyncio
async def test_keepalive_defers_expiry_publish() -> None:
    b = Broadcaster()
    queue = await b.subscribe(SCOPE)
    user_id, item_id = uuid.uuid4(), uuid.uuid4()
    b.set_presence(SCOPE, user_id, "Ann", item_id)

    await asyncio.sleep(0.1)
    b.set_presence(SCOPE, user_id, "Ann", item_id)  # keepalive before the first check fires
    await asyncio.sleep(0.1)  # past the original check time, before the refreshed one
    assert queue.empty()
    assert len(b._expiry_handles) == 1

    event = await asyncio.wait_for(queue.get(), timeout=1)
    assert event == {"type": "presence", "users": []}
    await asyncio.sleep(0.2)
    assert queue.empty()


@pytest.mark.asyncio
async def test_clear_presence_cancels_pending_expiry() -> None:
    b = Broadcaster()
    queue = await b.subscribe(SCOPE)
    user_id = uuid.uuid4()
    b.set_presence(SCOPE, user_id, "Ann", uuid.uuid4())
    b.clear_presence(SCOPE, user_id)

    await asyncio.sleep(0.3)

    assert queue.empty()
    assert b._expiry_handles == {}


def test_set_presence_without_event_loop_does_not_raise() -> None:
    b = Broadcaster()
    b.set_presence(SCOPE, uuid.uuid4(), "Ann", None)
    assert len(b.get_presence(SCOPE)) == 1


@pytest.mark.asyncio
async def test_expiry_is_published_even_if_get_presence_pruned_the_entry() -> None:
    b = Broadcaster()
    queue = await b.subscribe(SCOPE)
    b.set_presence(SCOPE, uuid.uuid4(), "Ann", uuid.uuid4())

    await asyncio.sleep(0.12)  # past the TTL, before the expiry check fires
    assert queue.empty()
    assert b.get_presence(SCOPE) == []  # quiet pruning

    event = await asyncio.wait_for(queue.get(), timeout=1)
    assert event == {"type": "presence", "users": []}


@pytest.mark.asyncio
async def test_empty_presence_buckets_are_removed() -> None:
    b = Broadcaster()
    user_id = uuid.uuid4()
    b.set_presence(SCOPE, user_id, "Ann", None)
    b.clear_presence(SCOPE, user_id)
    assert SCOPE not in b._presence

    b.set_presence(SCOPE, user_id, "Ann", None)
    await asyncio.sleep(0.12)
    assert b.get_presence(SCOPE) == []
    assert SCOPE not in b._presence
