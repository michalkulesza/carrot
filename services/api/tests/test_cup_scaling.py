import asyncio
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api import rate_limit
from api.models import SaveComponent
from api.routes.recipes.unit_preview import UnitPreviewRequest, unit_preview
from api.routes.recipes.update import _cup_conversions_for_save
from api.services import cup_resolver, variant_rebuild
from api.services.cup_resolver import load_cup_conversions, resolve_cup_conversions
from api.services.ingredient_conversions import CupConversion

pytestmark = pytest.mark.asyncio

FLOUR = CupConversion("g", Decimal("125"))


class Clock:
    now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture
def clock(monkeypatch):
    fake = Clock()
    monkeypatch.setattr(cup_resolver, "_now", fake)
    return fake


@pytest.fixture
def table(monkeypatch):
    """A fake conversions table; counts the sessions opened and the queries run."""
    state = SimpleNamespace(rows={}, sessions=0, queries=[])

    class Session:
        async def __aenter__(self):
            state.sessions += 1
            return self

        async def __aexit__(self, *exc):
            return False

    async def select(_session, names):
        state.queries.append(list(names))
        return {name: state.rows[name] for name in names if name in state.rows}

    monkeypatch.setattr(cup_resolver, "async_session_maker", Session)
    monkeypatch.setattr(cup_resolver, "_select_conversions", select)
    return state


async def test_hit_is_cached_for_an_hour(table, clock):
    table.rows["flour"] = FLOUR
    assert await load_cup_conversions(["flour"]) == {"flour": FLOUR}
    clock.now += cup_resolver._CACHE_HIT_TTL_SECONDS - 1
    assert await load_cup_conversions(["flour"]) == {"flour": FLOUR}
    assert table.sessions == 1
    clock.now += 2
    await load_cup_conversions(["flour"])
    assert table.sessions == 2


async def test_miss_is_cached_only_briefly(table, clock):
    assert await load_cup_conversions(["flour"]) == {}
    assert await load_cup_conversions(["flour"]) == {}
    assert table.sessions == 1
    table.rows["flour"] = FLOUR
    clock.now += cup_resolver._CACHE_MISS_TTL_SECONDS + 1
    assert await load_cup_conversions(["flour"]) == {"flour": FLOUR}
    assert table.sessions == 2


async def test_only_uncached_names_are_queried_in_one_batch(table, clock):
    table.rows["flour"] = FLOUR
    await load_cup_conversions(["flour"])
    await load_cup_conversions(["flour", "milk", "sugar"])
    assert table.sessions == 2
    assert table.queries[1] == ["milk", "sugar"]


async def test_cache_is_bounded(table, clock, monkeypatch):
    monkeypatch.setattr(cup_resolver, "_CACHE_MAX_NAMES", 2)
    await load_cup_conversions(["a", "b", "c"])
    assert len(cup_resolver._conversion_cache._entries) == 2


async def test_ai_resolution_updates_the_cache_immediately(table, clock, monkeypatch):
    assert await load_cup_conversions(["quinoa flour"]) == {}  # cached miss
    outcome = cup_resolver._Outcome(FLOUR, created=True, choice=None)
    monkeypatch.setattr(cup_resolver, "_resolve_locked", AsyncMock(return_value=outcome))
    monkeypatch.setattr(cup_resolver, "_cached_failures", AsyncMock(return_value=set()))

    result = await resolve_cup_conversions(["1 cup quinoa flour"], allow_llm=True)
    assert result == {"quinoa flour": FLOUR}

    sessions = table.sessions
    assert await load_cup_conversions(["quinoa flour"]) == {"quinoa flour": FLOUR}
    assert table.sessions == sessions  # served from cache, well inside the miss TTL


async def test_same_name_is_resolved_once_across_concurrent_callers(table, monkeypatch):
    calls = []
    release = asyncio.Event()

    async def locked(name, line):
        calls.append(name)
        await release.wait()
        return cup_resolver._Outcome(FLOUR, created=False)

    monkeypatch.setattr(cup_resolver, "_resolve_locked", locked)
    monkeypatch.setattr(cup_resolver, "_cached_failures", AsyncMock(return_value=set()))

    callers = [asyncio.create_task(resolve_cup_conversions(["1 cup quinoa flour"], allow_llm=True)) for _ in range(5)]
    await asyncio.sleep(0.05)
    release.set()
    results = await asyncio.gather(*callers)

    assert calls == ["quinoa flour"]
    assert all(result == {"quinoa flour": FLOUR} for result in results)
    assert not cup_resolver._inflight


async def test_global_semaphore_bounds_concurrent_resolutions(table, monkeypatch):
    running = peak = 0
    release = asyncio.Event()

    async def locked(name, line):
        nonlocal running, peak
        running += 1
        peak = max(peak, running)
        await release.wait()
        running -= 1
        return cup_resolver._Outcome(FLOUR, created=False)

    monkeypatch.setattr(cup_resolver, "_resolve_locked", locked)
    monkeypatch.setattr(cup_resolver, "_cached_failures", AsyncMock(return_value=set()))

    # Separate callers (like separate background jobs), each with its own ingredient.
    callers = [
        asyncio.create_task(resolve_cup_conversions([f"1 cup ingredient{'x' * i}"], allow_llm=True)) for i in range(1, 9)
    ]
    await asyncio.sleep(0.05)
    assert running == cup_resolver._MAX_CONCURRENT_RESOLUTIONS
    release.set()
    await asyncio.gather(*callers)
    assert peak == cup_resolver._MAX_CONCURRENT_RESOLUTIONS


@pytest.fixture
def lookups(monkeypatch):
    state = SimpleNamespace(calls=[], gate=asyncio.Event())

    async def run(recipe_id, scope, lines):
        state.calls.append((recipe_id, scope, lines))
        await state.gate.wait()

    monkeypatch.setattr(variant_rebuild, "run_cup_lookup", run)
    # conftest stubs schedule_cup_lookup for the other tests; this file wants the real one.
    monkeypatch.setattr(variant_rebuild, "schedule_cup_lookup", _real_schedule)
    return state


_real_schedule = variant_rebuild.schedule_cup_lookup


async def test_jobs_are_deduped_per_recipe_and_merge_lines(lookups):
    recipe_id = uuid4()
    variant_rebuild.schedule_cup_lookup(recipe_id, "scope", ["1 cup a"])
    await asyncio.sleep(0)
    variant_rebuild.schedule_cup_lookup(recipe_id, "scope", ["1 cup b", "1 cup a"])
    assert len(variant_rebuild._pending_lookups) == 1

    lookups.gate.set()
    job = variant_rebuild._pending_lookups[recipe_id]
    await job.task

    assert [lines for _, _, lines in lookups.calls] == [["1 cup a"], ["1 cup b", "1 cup a"]]
    assert not variant_rebuild._pending_lookups


async def test_pending_job_cap_drops_the_oldest(lookups, monkeypatch, caplog):
    monkeypatch.setattr(variant_rebuild, "MAX_PENDING_LOOKUPS", 3)
    ids = [uuid4() for _ in range(4)]
    for recipe_id in ids:
        variant_rebuild.schedule_cup_lookup(recipe_id, "scope", ["1 cup a"])
    assert list(variant_rebuild._pending_lookups) == ids[1:]
    assert any("dropping the oldest" in record.message for record in caplog.records)

    lookups.gate.set()
    await asyncio.gather(*(job.task for job in variant_rebuild._pending_lookups.values()))
    assert not variant_rebuild._pending_lookups


async def test_waiting_for_the_edit_lock_holds_no_resolution_slot(table, monkeypatch):
    from api.services.recipe_edit_locks import recipe_edit_locks

    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolve_cup_conversions)
    monkeypatch.setattr(cup_resolver, "_resolve_locked", AsyncMock(return_value=cup_resolver._Outcome(FLOUR, created=False)))
    monkeypatch.setattr(cup_resolver, "_cached_failures", AsyncMock(return_value=set()))
    monkeypatch.setattr(variant_rebuild, "LOCK_POLL_SECONDS", 0.01)
    recipe_id = uuid4()
    recipe_edit_locks.acquire(recipe_id, uuid4(), "c", "n")
    try:
        waiting = asyncio.create_task(variant_rebuild.run_cup_lookup(recipe_id, "scope", ["1 cup flour"]))
        await asyncio.sleep(0.05)
        assert not waiting.done()
        assert not cup_resolver._resolution_slots.locked()
        assert cup_resolver._resolution_slots._value == cup_resolver._MAX_CONCURRENT_RESOLUTIONS
    finally:
        waiting.cancel()
        recipe_edit_locks.clear()


async def test_non_cup_preview_makes_no_db_call(monkeypatch):
    def forbidden(*_args, **_kwargs):
        raise AssertionError("database touched")

    monkeypatch.setattr(cup_resolver, "async_session_maker", forbidden)
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolve_cup_conversions)
    user = SimpleNamespace(id=uuid4(), email="a@example.com")

    for line in ("2 tbsp olive oil", "3 eggs", "1 lb butter"):
        response = await unit_preview(UnitPreviewRequest(line=line, resolve=True), SimpleNamespace(), user)
        assert response.status in ("converted", "unchanged")


async def test_cup_preview_hits_the_db_once_then_the_cache(table, monkeypatch):
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolve_cup_conversions)
    table.rows["flour"] = FLOUR
    user = SimpleNamespace(id=uuid4(), email="a@example.com")
    body = UnitPreviewRequest(line="1 cup flour")

    for _ in range(3):
        response = await unit_preview(body, SimpleNamespace(), user)
        assert response.status == "converted"
    assert table.sessions == 1


async def test_save_does_one_batched_lookup_and_no_ai(table, monkeypatch):
    table.rows["flour"] = FLOUR
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolve_cup_conversions)
    ai = AsyncMock()
    monkeypatch.setattr(cup_resolver, "_resolve_locked", ai)

    def component(*ingredients):
        return SaveComponent(name="", yield_note="", ingredients=list(ingredients), steps=[])

    new = [component("1 cup flour", "2 cups milk"), component("1 cup sugar")]
    conversions = await _cup_conversions_for_save([], new)

    assert conversions == {"flour": FLOUR}
    assert table.sessions == 1
    assert sorted(table.queries[0]) == ["flour", "milk", "sugar"]
    ai.assert_not_awaited()


async def test_rate_limiter_forgets_idle_keys():
    limiter = rate_limit.SlidingWindowLimiter()
    for index in range(100):
        limiter.record(f"user:{index}", 0.0, 60)
    limiter.record("later", 1000.0, 60)
    assert list(limiter._hits) == ["later"]
    assert list(limiter._expires) == ["later"]
