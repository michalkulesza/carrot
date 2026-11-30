import importlib.util
from pathlib import Path
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "backfill_allergen_checks.py"
spec = importlib.util.spec_from_file_location("backfill_allergen_checks", SCRIPT)
backfill = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backfill)


class FakeSession:
    def __init__(self) -> None:
        self.commit = AsyncMock()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args) -> None:
        return None


def _batches(monkeypatch, batches):
    """Serves the given id batches in order, ignoring the cursor except to record it."""
    seen_cursors = []
    remaining = list(batches)

    async def unchecked_after(_session, after_id, _limit):
        seen_cursors.append(after_id)
        return remaining.pop(0) if remaining else []

    monkeypatch.setattr(backfill, "_unchecked_recipe_ids_after", unchecked_after)
    monkeypatch.setattr(backfill, "async_session_maker", lambda: FakeSession())
    return seen_cursors


@pytest.mark.asyncio
async def test_run_skips_batches_that_queue_nothing_and_advances_the_cursor(monkeypatch) -> None:
    first, second, third = [uuid4()], [uuid4()], [uuid4()]
    cursors = _batches(monkeypatch, [first, second, third])
    ensure = AsyncMock(side_effect=[0, 0, 1])
    monkeypatch.setattr(backfill, "ensure_allergen_checks", ensure)

    queued = await backfill.queue_first_batch_with_work(1)

    assert queued == 1
    assert cursors == [backfill.FIRST_RECIPE_ID, first[-1], second[-1]]
    assert [call.args[1] for call in ensure.await_args_list] == [first, second, third]


@pytest.mark.asyncio
async def test_run_stops_with_zero_when_every_remaining_recipe_is_skipped(monkeypatch) -> None:
    batches = [[uuid4()], [uuid4()]]
    _batches(monkeypatch, batches)
    ensure = AsyncMock(return_value=0)
    monkeypatch.setattr(backfill, "ensure_allergen_checks", ensure)

    assert await backfill.queue_first_batch_with_work(1) == 0
    assert ensure.await_count == 2


@pytest.mark.asyncio
async def test_run_commits_each_batch_it_queues(monkeypatch) -> None:
    _batches(monkeypatch, [[uuid4()]])
    session = FakeSession()
    monkeypatch.setattr(backfill, "async_session_maker", lambda: session)
    monkeypatch.setattr(backfill, "ensure_allergen_checks", AsyncMock(return_value=1))

    assert await backfill.queue_first_batch_with_work(10) == 1
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_dry_run_lists_only_recipes_whose_audience_avoids_something(monkeypatch) -> None:
    avoiding, skipped = uuid4(), uuid4()
    _batches(monkeypatch, [[avoiding, skipped]])
    audience = AsyncMock(return_value={avoiding})
    monkeypatch.setattr(backfill, "async_session_maker", lambda: FakeSession())
    monkeypatch.setattr(backfill, "avoiding_recipe_ids", audience)
    ensure = AsyncMock()
    monkeypatch.setattr(backfill, "ensure_allergen_checks", ensure)

    assert await backfill.find_recipes_to_queue(10) == [avoiding]
    audience.assert_awaited_once()
    ensure.assert_not_awaited()
