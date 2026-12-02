import asyncio
from decimal import Decimal
from unittest.mock import AsyncMock, Mock

import pytest

from api.services import cup_resolver
from api.services.cup_resolver import _Candidate, _CupAnswer, _Portion, _Related
from api.services.ingredient_conversions import CupConversion

pytestmark = pytest.mark.asyncio

FLOUR_LINE = "1 cup quinoa flour"
FLOUR = "quinoa flour"


class FakeSession:
    def __init__(self):
        self.execute = AsyncMock()
        self.commit = AsyncMock()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


@pytest.fixture
def env(monkeypatch):
    session = FakeSession()
    monkeypatch.setattr(cup_resolver, "async_session_maker", lambda: session)
    state = Mock()
    state.session = session
    state.table = {}
    state.recheck = []
    state.candidates = {
        10: _Candidate(10, "Quinoa flour", {
            100: _Portion(100, "cup", 120.0, 120.0),
            101: _Portion(101, "0.5 cup, packed", 70.0, 140.0),
        }),
        11: _Candidate(11, "Milk, whole", {200: _Portion(200, "cup", 244.0, 244.0)}),
    }
    state.related = {
        7: _Related(7, "flour", "g", 125.0, 1, 2),
        8: _Related(8, "milk", "ml", None, 3, 4),
    }
    state.inserted = []
    state.insert_result = None
    state.gemini = AsyncMock()
    state.report = Mock()

    async def select(_session, names):
        if state.recheck:
            return state.recheck.pop(0)
        return {n: c for n, c in state.table.items() if n in names}

    async def insert(_session, name, choice):
        state.inserted.append((name, choice))
        if state.insert_result is not None:
            return state.insert_result
        return CupConversion(choice.unit, Decimal(str(choice.grams_per_cup)) if choice.grams_per_cup else None), True

    monkeypatch.setattr(cup_resolver, "_select_conversions", select)
    monkeypatch.setattr(cup_resolver, "_fetch_candidates", AsyncMock(return_value=state.candidates))
    monkeypatch.setattr(cup_resolver, "_fetch_related", AsyncMock(return_value=state.related))
    monkeypatch.setattr(cup_resolver, "_insert_or_read", insert)
    monkeypatch.setattr(cup_resolver, "_ask_gemini", state.gemini)
    monkeypatch.setattr(cup_resolver, "report_ingredient_conversion", state.report)
    state.cached = set()
    state.failures = []

    async def cached_failures(_session, names):
        return {name for name in names if name in state.cached}

    async def record_failure(name, reason):
        state.failures.append((name, reason))
        if name in state.cached:
            return False
        state.cached.add(name)
        return True

    monkeypatch.setattr(cup_resolver, "_cached_failures", cached_failures)
    monkeypatch.setattr(cup_resolver, "_record_failure", record_failure)
    return state


async def resolve(allow_llm=True):
    return await cup_resolver.resolve_cup_conversions([FLOUR_LINE], allow_llm=allow_llm)


def reported(env):
    return env.report.call_args


async def test_alias_copies_row(env):
    env.gemini.return_value = _CupAnswer(choice="alias", alias_of_id=7)
    result = await resolve()
    assert result[FLOUR] == CupConversion("g", Decimal("125.0"))
    name, choice = env.inserted[0]
    assert (choice.source, choice.fdc_id, choice.fdc_portion_id) == ("alias", 1, 2)
    assert reported(env).args == ("alias",)
    env.session.commit.assert_awaited_once()


async def test_fdc_computes_grams_from_portion(env):
    env.gemini.return_value = _CupAnswer(choice="fdc", fdc_id=10, portion_id=101, unit="g")
    result = await resolve()
    assert result[FLOUR].grams_per_cup == Decimal("140.0")
    assert reported(env).args == ("fdc",)
    assert reported(env).kwargs["portion_measure"] == "0.5 cup, packed"


async def test_fdc_ml_has_no_grams(env):
    env.gemini.return_value = _CupAnswer(choice="fdc", fdc_id=11, portion_id=200, unit="ml")
    result = await resolve()
    assert result[FLOUR] == CupConversion("ml", None)


async def test_estimate_reports_error_source(env):
    env.gemini.return_value = _CupAnswer(choice="estimate", unit="g", grams_per_cup=90)
    result = await resolve()
    assert result[FLOUR].grams_per_cup == Decimal("90.0")
    assert reported(env).args == ("llm_estimate",)


@pytest.mark.parametrize("answer, reason", [
    (_CupAnswer(choice="alias", alias_of_id=99), "alias_not_offered"),
    (_CupAnswer(choice="fdc", fdc_id=99, portion_id=100, unit="g"), "fdc_not_offered"),
    (_CupAnswer(choice="fdc", fdc_id=10, portion_id=200, unit="g"), "fdc_not_offered"),
    (_CupAnswer(choice="fdc", fdc_id=10, portion_id=100, unit="kg"), "invalid_unit"),
    (_CupAnswer(choice="estimate", unit="g", grams_per_cup=5), "grams_out_of_range"),
    (_CupAnswer(choice="estimate", unit="g", grams_per_cup=500), "grams_out_of_range"),
    (_CupAnswer(choice="estimate", unit="g"), "grams_out_of_range"),
    (_CupAnswer(choice="estimate", unit="cup", grams_per_cup=100), "invalid_unit"),
])
async def test_rejections_are_unresolved(env, answer, reason):
    env.gemini.return_value = answer
    assert await resolve() == {}
    assert env.inserted == []
    assert reported(env).args == ("unresolved",)
    assert reported(env).kwargs["reason"] == reason


async def test_timeout_is_unresolved(env, monkeypatch):
    monkeypatch.setattr(cup_resolver, "_RESOLVE_TIMEOUT_SECONDS", 0.01)

    async def slow(_prompt):
        import asyncio
        await asyncio.sleep(1)

    env.gemini.side_effect = slow
    assert await resolve() == {}
    assert reported(env).kwargs["reason"] == "timeout"


async def test_gemini_exception_is_unresolved(env):
    env.gemini.side_effect = RuntimeError("boom")
    assert await resolve() == {}
    assert reported(env).kwargs["reason"] == "error:RuntimeError"


async def test_table_hit_skips_gemini(env):
    env.table[FLOUR] = CupConversion("g", Decimal("120"))
    assert await resolve() == {FLOUR: CupConversion("g", Decimal("120"))}
    env.gemini.assert_not_awaited()
    env.report.assert_not_called()


async def test_allow_llm_false_skips_gemini(env):
    assert await resolve(allow_llm=False) == {}
    env.gemini.assert_not_awaited()
    env.report.assert_not_called()


async def test_recheck_after_lock_finds_row(env):
    env.recheck = [{}, {FLOUR: CupConversion("g", Decimal("111"))}]
    result = await resolve()
    assert result[FLOUR] == CupConversion("g", Decimal("111"))
    env.gemini.assert_not_awaited()
    env.report.assert_not_called()


async def test_insert_conflict_returns_existing_without_report(env):
    env.gemini.return_value = _CupAnswer(choice="estimate", unit="g", grams_per_cup=90)
    env.insert_result = (CupConversion("g", Decimal("95")), False)
    result = await resolve()
    assert result[FLOUR] == CupConversion("g", Decimal("95"))
    env.report.assert_not_called()


async def test_unnamed_lines_are_skipped(env):
    assert await cup_resolver.resolve_cup_conversions([""], allow_llm=True) == {}


async def test_cups_in_portion():
    f = cup_resolver.cups_in_portion
    assert f("cup", 1.0) == 1.0
    assert f("1 cup, chopped", None) == 1.0
    assert f("0.5 cup", 1) == 0.5
    assert f("1/2 cup", None) == 0.5
    assert f("1 1/2 cup", None) == 1.5
    assert f("cup, shredded", 2.0) == 2.0
    assert f("tbsp", 1) is None
    assert f("cupcake", 1) is None


@pytest.mark.parametrize("outcome, level", [("alias", "warning"), ("fdc", "warning"), ("llm_estimate", "error"), ("unresolved", "warning")])
async def test_report_levels(monkeypatch, outcome, level):
    from api.services import monitoring

    emit = Mock()
    monkeypatch.setattr(monitoring, "_emit", emit)
    monitoring.report_ingredient_conversion(
        outcome, line="1 cup x", normalized_name="x", fdc_description=None,
        portion_measure=None, unit="g", grams_per_cup=100.0,
    )
    assert emit.call_args.args[0] == level
    assert emit.call_args.kwargs["fingerprint"] == ["ingredient_conversion", outcome, "x"]


async def test_descriptor_fallback_hits_the_table_without_gemini(env):
    chips = CupConversion("g", Decimal("168"))
    env.table["chocolate chips"] = chips

    result = await cup_resolver.resolve_cup_conversions(["1 cup large chocolate chips"], allow_llm=True)

    assert result == {"large chocolate chips": chips}
    env.gemini.assert_not_awaited()



async def test_cached_failure_skips_gemini_and_sentry(env):
    env.cached.add(FLOUR)

    assert await resolve() == {}

    env.gemini.assert_not_awaited()
    env.report.assert_not_called()


async def test_failure_is_cached_and_reported_once_per_window(env):
    env.gemini.side_effect = RuntimeError("boom")

    assert await resolve() == {}
    assert env.failures == [(FLOUR, "error:RuntimeError")]
    assert env.report.call_count == 1

    env.cached.clear()
    env.cached.add("other")
    await cup_resolver._report_unresolved(FLOUR, FLOUR_LINE, "timeout")
    await cup_resolver._report_unresolved(FLOUR, FLOUR_LINE, "timeout")
    assert env.report.call_count == 2


async def test_failure_cached_by_a_concurrent_import_is_seen_after_the_lock(env, monkeypatch):
    calls = []

    async def cached_after_first(_session, names):
        calls.append(names)
        return set(names) if len(calls) > 1 else set()

    monkeypatch.setattr(cup_resolver, "_cached_failures", cached_after_first)

    assert await resolve() == {}
    env.gemini.assert_not_awaited()
    env.report.assert_not_called()


async def test_record_failure_uses_short_retry_for_transient_errors(monkeypatch):
    seen = []

    class Session(FakeSession):
        def __init__(self):
            super().__init__()

            async def execute(_statement, params):
                seen.append(params["retry"])
                return Mock(first=Mock(return_value=None))

            self.execute = execute

    monkeypatch.setattr(cup_resolver, "async_session_maker", Session)

    for reason in ("timeout", "error:ClientError", "grams_out_of_range"):
        assert await cup_resolver._record_failure("x", reason) is False
    assert seen == [cup_resolver._TRANSIENT_RETRY, cup_resolver._TRANSIENT_RETRY, cup_resolver._REJECTED_RETRY]
