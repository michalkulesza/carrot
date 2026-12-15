import asyncio
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from api.services import data_migrations, shopping_event_backfill

# No database fixture exists, so a fake session stands in for the DB and event writes are recorded.


def item(completed: bool, n: int):
    return SimpleNamespace(
        id=uuid.UUID(int=n), household_id=uuid.uuid4(), user_id=uuid.uuid4(), text="milk", category="dairy",
        completed=completed, created_at=datetime(2026, 1, 1), updated_at=datetime(2026, 1, 2, tzinfo=timezone.utc),
    )


class FakeSession:
    def __init__(self, items):
        self.items, self.commits = items, 0

    async def execute(self, statement):
        params = list(statement.compile().params.values())
        after = next((p for p in params if isinstance(p, uuid.UUID)), None)
        limit = next(p for p in params if isinstance(p, int))
        rows = [i for i in sorted(self.items, key=lambda i: i.id) if after is None or i.id > after][:limit]
        return SimpleNamespace(scalars=lambda: iter(rows))

    async def commit(self):
        self.commits += 1


@pytest.fixture
def fake_db(monkeypatch):
    def install(*items):
        session = FakeSession(list(items))
        events = []

        @asynccontextmanager
        async def maker():
            yield session

        async def record(_session, *, items, kind, created_at, **kwargs):
            events.extend((i.id, kind, created_at) for i in items)

        monkeypatch.setattr(shopping_event_backfill, "async_session_maker", maker)
        monkeypatch.setattr(shopping_event_backfill, "record_shopping_events", record)
        return session, events
    return install


@pytest.fixture
def marker(monkeypatch):
    state = SimpleNamespace(done=False, marked=0)

    async def is_done(name):
        assert name == "shopping_item_events_v1"
        return state.done

    async def mark_done(name):
        assert name == "shopping_item_events_v1"
        state.done, state.marked = True, state.marked + 1

    monkeypatch.setattr(data_migrations, "is_done", is_done)
    monkeypatch.setattr(data_migrations, "mark_done", mark_done)
    return state


@pytest.mark.asyncio
async def test_backfill_writes_added_and_bought_events(fake_db):
    open_item, done_item = item(False, 1), item(True, 2)
    session, events = fake_db(open_item, done_item)

    report = await shopping_event_backfill.backfill_shopping_item_events()

    assert (report.items, report.bought) == (2, 1)
    assert [(e[0], e[1]) for e in events] == [(open_item.id, "added"), (done_item.id, "added"), (done_item.id, "bought")]
    assert events[0][2].tzinfo is timezone.utc and events[2][2] == done_item.updated_at
    assert session.commits == 1


@pytest.mark.asyncio
async def test_dry_run_writes_nothing(fake_db):
    session, events = fake_db(item(True, 1))

    report = await shopping_event_backfill.backfill_shopping_item_events(apply=False)

    assert (report.items, report.bought) == (1, 1) and events == [] and session.commits == 0


@pytest.mark.asyncio
async def test_backfill_commits_once_per_batch_and_pauses_between(fake_db, monkeypatch):
    session, events = fake_db(*[item(False, n) for n in range(1, 6)])
    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(shopping_event_backfill.asyncio, "sleep", fake_sleep)

    report = await shopping_event_backfill.backfill_shopping_item_events(batch_size=2, batch_pause=0.25)

    assert report.items == 5 and len(events) == 5 and session.commits == 3 and sleeps == [0.25, 0.25, 0.25]


@pytest.mark.asyncio
async def test_automatic_backfill_skips_when_marked_done(fake_db, marker):
    _, events = fake_db(item(True, 1))
    marker.done = True

    await shopping_event_backfill.run_automatic_backfill()

    assert events == [] and marker.marked == 0


@pytest.mark.asyncio
async def test_automatic_backfill_runs_then_marks_done(fake_db, marker):
    _, events = fake_db(item(True, 1))

    await shopping_event_backfill.run_automatic_backfill(batch_pause=0)

    assert len(events) == 2 and marker.marked == 1


@pytest.mark.asyncio
async def test_automatic_backfill_failure_is_logged_and_leaves_run_unmarked(fake_db, marker, monkeypatch):
    fake_db(item(True, 1))

    async def boom(*args, **kwargs):
        raise RuntimeError("db down")

    monkeypatch.setattr(shopping_event_backfill, "backfill_shopping_item_events", boom)

    await shopping_event_backfill.run_automatic_backfill()

    assert marker.marked == 0


@pytest.mark.asyncio
async def test_automatic_backfill_cancellation_leaves_run_unmarked(fake_db, marker, monkeypatch):
    fake_db(item(True, 1))

    async def cancelled(*args, **kwargs):
        raise asyncio.CancelledError

    monkeypatch.setattr(shopping_event_backfill, "backfill_shopping_item_events", cancelled)

    with pytest.raises(asyncio.CancelledError):
        await shopping_event_backfill.run_automatic_backfill()

    assert marker.marked == 0
