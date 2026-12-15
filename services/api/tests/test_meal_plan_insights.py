import uuid
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

from api.meal_plan_text import is_leftover, is_takeaway, normalize_quick_meal
from api.routes.meal_plan import router
from api.routes.meal_plan.insights import get_meal_plan_insights
from api.services.meal_plan_insights import (
    Entry,
    InsightRecipe,
    compute_insights,
)

TODAY = date(2026, 7, 14)


def _recipe(title: str = "Dish", protein: list[str] | None = None, carb: list[str] | None = None) -> InsightRecipe:
    return InsightRecipe(id=uuid.uuid4(), title=title, protein=protein or [], carb=carb or [])


def _library(*recipes: InsightRecipe) -> dict[uuid.UUID, InsightRecipe]:
    return {recipe.id: recipe for recipe in recipes}


def _day(offset: int) -> date:
    """offset 0 = today, 1 = yesterday."""
    return TODAY - timedelta(days=offset)


def _plan(recipe: InsightRecipe, *offsets: int) -> list[Entry]:
    return [Entry(date=_day(offset), recipe_id=recipe.id, text=None) for offset in offsets]


def _quick(text: str, *offsets: int) -> list[Entry]:
    return [Entry(date=_day(offset), recipe_id=None, text=text) for offset in offsets]


def _period(entries: list[Entry], recipes: dict, period: str) -> dict:
    return compute_insights(entries, recipes, TODAY)["periods"][period]


# ---- text helpers ----


def test_normalize_quick_meal() -> None:
    assert normalize_quick_meal("  Eating   OUT!! ") == "eating out"
    assert normalize_quick_meal("Ｔakeaway.") == "takeaway"


@pytest.mark.parametrize(
    "text",
    [
        "Takeaway", "take-out tonight", "Pizza delivery", "Eating out", "Restaurant", "order in",
        "na wynos", "Dowóz", "Restauracja",
        "Lieferdienst", "Essen gehen", "Pizza bestellen", "Imbiss",
        "À emporter", "Livraison", "Resto", "Restaurant",
        "Para llevar", "A domicilio", "Comer fuera",
        "Asporto", "Cena fuori", "Pizza a domicilio",
        "Take away", "Entrega", "Comer fora",
    ],
)
def test_is_takeaway_true(text: str) -> None:
    assert is_takeaway(text)


@pytest.mark.parametrize("text", ["Takeaways are bad", "Pasta", "Retake awayday", "Lemon chicken", "Deliveryman soup"])
def test_is_takeaway_false(text: str) -> None:
    assert not is_takeaway(text)


@pytest.mark.parametrize(
    "text", ["Leftovers", "resztki", "Reste", "Restes", "Sobras", "Avanzi", "Sobrantes", "leftovers from Sunday"]
)
def test_is_leftover_true(text: str) -> None:
    assert is_leftover(text)


@pytest.mark.parametrize("text", ["Pasta", "Restaurant", "Resteessen"])
def test_is_leftover_false(text: str) -> None:
    assert not is_leftover(text)


# ---- window / counting ----


def test_returns_all_five_periods_with_lengths() -> None:
    periods = compute_insights([], {}, TODAY)["periods"]

    assert {key: value["days_total"] for key, value in periods.items()} == {
        "7d": 7, "30d": 30, "3m": 91, "6m": 182, "12m": 365,
    }


@pytest.mark.parametrize("period,days", [("7d", 7), ("30d", 30), ("3m", 91), ("6m", 182), ("12m", 365)])
def test_window_boundaries_today_inclusive_future_excluded(period: str, days: int) -> None:
    recipe = _recipe()
    entries = _plan(recipe, 0, days - 1, days) + [Entry(date=TODAY + timedelta(days=1), recipe_id=recipe.id, text=None)]

    stats = _period(entries, _library(recipe), period)

    assert stats["days_planned"] == 2


def test_same_recipe_twice_same_day_counts_once() -> None:
    recipe = _recipe(protein=["chicken"], carb=["rice"])
    entries = _plan(recipe, 0, 0)

    stats = _period(entries, _library(recipe), "7d")

    assert stats["different_dishes"] == 1
    assert stats["protein"] == [{"slug": "chicken", "count": 1}]
    assert stats["carb"] == [{"slug": "rice", "count": 1}]


def test_strip_marks_recipe_quick_and_none_oldest_first() -> None:
    recipe = _recipe()
    entries = _plan(recipe, 0) + _quick("Toast", 1) + _plan(recipe, 2) + _quick("Toast", 2) + _plan(recipe, 6)

    stats = _period(entries, _library(recipe), "7d")

    assert stats["strip"] == "rnnnrqr"
    assert stats["days_planned"] == 4


def test_strip_only_for_short_periods() -> None:
    periods = compute_insights([], {}, TODAY)["periods"]

    assert len(periods["30d"]["strip"]) == 30
    assert periods["3m"]["strip"] is None
    assert periods["6m"]["strip"] is None
    assert periods["12m"]["strip"] is None


def test_different_dishes_excludes_takeaways_and_leftovers_and_dedupes_text() -> None:
    recipe = _recipe()
    entries = (
        _plan(recipe, 0)
        + _quick("Toast", 1)
        + _quick("toast!", 2)
        + _quick("Takeaway", 3)
        + _quick("Leftovers", 4)
    )

    stats = _period(entries, _library(recipe), "7d")

    assert stats["different_dishes"] == 2
    assert stats["takeaways"] == 1
    assert stats["days_planned"] == 5


def test_multi_protein_counts_each_and_none_and_unclassified_skipped() -> None:
    both = _recipe(protein=["chicken", "fish"], carb=["none"])
    plain = _recipe(protein=["none"])
    unclassified = _recipe()
    entries = _plan(both, 0, 1) + _plan(plain, 2) + _plan(unclassified, 3)

    stats = _period(entries, _library(both, plain, unclassified), "7d")

    assert stats["protein"] == [{"slug": "chicken", "count": 2}, {"slug": "fish", "count": 2}]
    assert stats["carb"] == []


def test_bars_sorted_and_capped() -> None:
    proteins = ["chicken", "beef", "pork", "lamb", "turkey", "fish", "seafood"]
    recipes = [_recipe(protein=[slug]) for slug in proteins]
    entries = [entry for index, recipe in enumerate(recipes) for entry in _plan(recipe, index)]
    entries += _plan(recipes[3], 10)

    stats = _period(entries, _library(*recipes), "30d")

    assert len(stats["protein"]) == 6
    assert stats["protein"][0] == {"slug": "lamb", "count": 2}
    assert [item["slug"] for item in stats["protein"][1:]] == ["chicken", "beef", "pork", "turkey", "fish"]


def test_carb_bars_capped_at_five() -> None:
    carbs = ["pasta", "noodles", "rice", "potatoes", "bread", "grains"]
    recipes = [_recipe(carb=[slug]) for slug in carbs]
    entries = [entry for index, recipe in enumerate(recipes) for entry in _plan(recipe, index)]

    assert len(_period(entries, _library(*recipes), "30d")["carb"]) == 5


def test_response_has_no_tip() -> None:
    assert all("tip" not in stats for stats in compute_insights([], {}, TODAY)["periods"].values())


# ---- route ----


def _result(rows: list[tuple]) -> SimpleNamespace:
    return SimpleNamespace(all=lambda: rows)


@pytest.mark.asyncio
async def test_route_aggregates_entries_and_recipes() -> None:
    household_id = uuid.uuid4()
    chicken_id, fish_id = uuid.uuid4(), uuid.uuid4()
    today = datetime.now(timezone.utc).date()
    entry_rows = [
        (today - timedelta(days=100), fish_id, None),
        (today - timedelta(days=1), chicken_id, None),
    ]
    recipe_rows = [
        (chicken_id, "Chicken", ["chicken"], ["rice"]),
        (fish_id, "Old fish", ["fish"], []),
    ]
    session = SimpleNamespace(execute=AsyncMock(side_effect=[_result(entry_rows), _result(recipe_rows)]))

    body = await get_meal_plan_insights(today=today.isoformat(), user=SimpleNamespace(), session=session, household_id=household_id)

    assert session.execute.await_count == 2
    assert set(body["periods"]) == {"7d", "30d", "3m", "6m", "12m"}
    assert "tip" not in body["periods"]["30d"]
    assert body["periods"]["30d"]["protein"] == [{"slug": "chicken", "count": 1}]


@pytest.mark.asyncio
async def test_route_skips_recipe_queries_when_no_entries() -> None:
    session = SimpleNamespace(execute=AsyncMock(return_value=_result([])))

    body = await get_meal_plan_insights(
        today=datetime.now(timezone.utc).date().isoformat(), user=SimpleNamespace(), session=session, household_id=uuid.uuid4()
    )

    session.execute.assert_awaited_once()
    assert body["periods"]["7d"]["days_planned"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("value", ["20260714", "2026-02-30", "x", ""])
async def test_route_rejects_malformed_today(value: str) -> None:
    session = SimpleNamespace(execute=AsyncMock())

    with pytest.raises(HTTPException) as exc_info:
        await get_meal_plan_insights(today=value, user=SimpleNamespace(), session=session, household_id=uuid.uuid4())

    assert exc_info.value.status_code == 400
    session.execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_route_rejects_today_far_from_server_date() -> None:
    far = (datetime.now(timezone.utc).date() + timedelta(days=5)).isoformat()

    with pytest.raises(HTTPException) as exc_info:
        await get_meal_plan_insights(today=far, user=SimpleNamespace(), session=SimpleNamespace(), household_id=uuid.uuid4())

    assert exc_info.value.status_code == 400


def test_route_requires_auth_and_household_dependencies() -> None:
    route = next(route for route in router.routes if route.path == "/meal-plan/insights")
    names = {dependency.call.__name__ for dependency in route.dependant.dependencies}

    assert "get_active_household_id" in names
    assert any("current" in name and "user" in name for name in names)


def test_route_is_not_shadowed_by_date_route() -> None:
    paths = [route.path for route in router.routes]

    assert paths.index("/meal-plan/insights") < paths.index("/meal-plan/{date_str}")


def test_statements_are_household_scoped() -> None:
    from sqlalchemy.dialects import postgresql

    from api.routes.meal_plan.insights import _entries_statement

    household_id = uuid.uuid4()
    entries_sql = str(_entries_statement(household_id, TODAY).compile(dialect=postgresql.dialect()))

    assert "meal_plan_entries.household_id =" in entries_sql
