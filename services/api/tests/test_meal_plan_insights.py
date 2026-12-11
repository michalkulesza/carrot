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
    SuggestionCandidate,
    compute_insights,
    proteins_needing_suggestions,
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


def _period(entries: list[Entry], recipes: dict, period: str, suggestions: dict | None = None) -> dict:
    return compute_insights(entries, recipes, TODAY, suggestions)["periods"][period]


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


# ---- tips ----


def test_tip_no_plans() -> None:
    assert _period([], {}, "30d")["tip"] == {"key": "noPlans", "values": {}, "recipes": []}


def _rare_fish_setup():
    chicken = _recipe("Chicken", protein=["chicken"], carb=["rice"])
    fish = _recipe("Old fish", protein=["fish"])
    entries = _plan(fish, 100, 120, 10) + _plan(chicken, 1, 2, 3, 4)
    return chicken, fish, entries


def test_tip_rare_protein_suggest_with_recipes_excluding_planned() -> None:
    chicken, fish, entries = _rare_fish_setup()
    salmon, tacos, planned = SuggestionCandidate(uuid.uuid4(), "Salmon"), SuggestionCandidate(uuid.uuid4(), "Tacos"), SuggestionCandidate(fish.id, "Old fish")
    extra = SuggestionCandidate(uuid.uuid4(), "Extra")
    suggestions = {"fish": [planned, salmon, tacos, extra]}

    tip = _period(entries, _library(chicken, fish), "30d", suggestions)["tip"]

    assert tip == {
        "key": "rareProteinSuggest",
        "values": {"protein": "fish", "count": 1},
        "recipes": [{"id": str(salmon.id), "title": "Salmon"}, {"id": str(tacos.id), "title": "Tacos"}],
    }


def test_tip_rare_protein_needs_suggestions_and_period_30d_plus() -> None:
    chicken, fish, entries = _rare_fish_setup()
    recipes = _library(chicken, fish)

    assert _period(entries, recipes, "30d")["tip"]["key"] != "rareProteinSuggest"
    suggestions = {"fish": [SuggestionCandidate(uuid.uuid4(), "Salmon")]}
    assert _period(entries, recipes, "7d", suggestions)["tip"]["key"] != "rareProteinSuggest"
    assert proteins_needing_suggestions(entries, recipes, TODAY) == {"fish"}


def test_tip_rare_protein_ignores_protein_planned_once_in_year() -> None:
    chicken = _recipe(protein=["chicken"])
    fish = _recipe(protein=["fish"])
    entries = _plan(fish, 100) + _plan(chicken, 1, 2)

    assert proteins_needing_suggestions(entries, _library(chicken, fish), TODAY) == set()


def test_tip_carb_dominance() -> None:
    pasta = _recipe(carb=["pasta"])
    potatoes = _recipe(carb=["potatoes"])
    entries = _plan(pasta, 0, 1, 2, 3, 4, 5) + _plan(potatoes, 6, 7)

    tip = _period(entries, _library(pasta, potatoes), "30d")["tip"]

    assert tip == {
        "key": "carbDominance",
        "values": {"carb": "pasta", "count": 6, "otherCarb": "potatoes", "otherCount": 2},
        "recipes": [],
    }


def test_tip_carb_dominance_needs_ratio_and_min_count() -> None:
    pasta = _recipe(carb=["pasta"])
    rice = _recipe(carb=["rice"])
    few = _plan(pasta, 0, 1) + _plan(rice, 2)
    close = _plan(pasta, 0, 1, 2, 3) + _plan(rice, 4, 5, 6)

    assert _period(few, _library(pasta, rice), "30d")["tip"] is None or _period(few, _library(pasta, rice), "30d")["tip"]["key"] != "carbDominance"
    assert (_period(close, _library(pasta, rice), "30d")["tip"] or {}).get("key") != "carbDominance"


def test_tip_takeaway_rate_for_long_periods_only() -> None:
    entries = [entry for offset in range(0, 91, 7) for entry in _quick("Takeaway", offset)]  # 13 in 91d = 1/week

    long_tip = _period(entries, {}, "3m")["tip"]
    short_tip = _period(entries, {}, "30d")["tip"]

    assert long_tip == {"key": "takeawayRate", "values": {"count": 13}, "recipes": []}
    assert (short_tip or {}).get("key") != "takeawayRate"


def test_tip_top_recipe() -> None:
    lemon = _recipe("Lemon pasta")
    other = _recipe("Other")
    entries = _plan(lemon, 1, 5, 9, 13) + _plan(other, 2, 6) + _plan(lemon, 15)
    # spread over many days so planning is not sparse in 3m is irrelevant; topRecipe precedes planningGap

    tip = _period(entries, _library(lemon, other), "3m")["tip"]

    assert tip == {
        "key": "topRecipe",
        "values": {"dishes": 2, "count": 5},
        "recipes": [{"id": str(lemon.id), "title": "Lemon pasta"}],
    }


def test_tip_missing_protein_7d_only() -> None:
    chicken = _recipe(protein=["chicken"])
    entries = _plan(chicken, 0, 1, 2, 3, 4, 5, 6)
    entries_two = _plan(chicken, 0, 1) + _quick("Toast", 2, 3, 4, 5, 6)

    assert _period(entries_two, _library(chicken), "7d")["tip"] == {
        "key": "missingProtein",
        "values": {"protein": "chicken", "count": 2},
        "recipes": [],
    }
    assert _period(entries, _library(chicken), "7d")["tip"]["key"] == "missingProtein"
    assert (_period(entries_two, _library(chicken), "30d")["tip"] or {}).get("key") != "missingProtein"


def test_tip_missing_protein_not_when_fish_present() -> None:
    chicken = _recipe(protein=["chicken"])
    fish = _recipe(protein=["fish"])
    entries = _plan(chicken, 0, 1, 2, 3) + _plan(fish, 4, 5, 6)

    assert _period(entries, _library(chicken, fish), "7d")["tip"] is None


def test_tip_planning_gap_and_none() -> None:
    recipe = _recipe()
    sparse = _plan(recipe, 0, 3, 8)
    full = _plan(recipe, *range(30))

    assert _period(sparse, _library(recipe), "30d")["tip"] == {
        "key": "planningGap",
        "values": {"planned": 3, "total": 30},
        "recipes": [],
    }
    assert _period(full, _library(recipe), "30d")["tip"] is None


def test_precedence_rare_protein_before_carb_dominance_before_takeaway_before_top_recipe() -> None:
    pasta = _recipe("Pasta", protein=["chicken"], carb=["pasta"])
    rice = _recipe("Rice", carb=["rice"])
    fish = _recipe("Fish", protein=["fish"])
    suggestions = {"fish": [SuggestionCandidate(uuid.uuid4(), "Salmon")]}
    base = _plan(fish, 200, 210) + _plan(pasta, 0, 1, 2, 3, 4, 5, 6, 7) + _plan(rice, 8) + [
        entry for offset in range(0, 91, 3) for entry in _quick("Takeaway", offset + 20)
    ]
    recipes = _library(pasta, rice, fish)

    assert _period(base, recipes, "3m", suggestions)["tip"]["key"] == "rareProteinSuggest"
    assert _period(base, recipes, "3m")["tip"]["key"] == "carbDominance"

    no_carb = [entry for entry in base if entry.recipe_id != pasta.id] + _plan(rice, 0, 1, 2, 3) + _plan(pasta, 4, 5, 6)
    assert _period(no_carb, recipes, "3m")["tip"]["key"] == "takeawayRate"

    no_takeaway = [entry for entry in no_carb if entry.recipe_id is not None]
    assert _period(no_takeaway, recipes, "3m")["tip"]["key"] == "topRecipe"


# ---- route ----


def _result(rows: list[tuple]) -> SimpleNamespace:
    return SimpleNamespace(all=lambda: rows)


@pytest.mark.asyncio
async def test_route_aggregates_and_fetches_suggestions_for_rare_protein() -> None:
    household_id = uuid.uuid4()
    chicken_id, fish_id, suggestion_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    today = datetime.now(timezone.utc).date()
    entry_rows = [
        (today - timedelta(days=100), fish_id, None),
        (today - timedelta(days=120), fish_id, None),
        (today - timedelta(days=1), chicken_id, None),
    ]
    recipe_rows = [
        (chicken_id, "Chicken", ["chicken"], ["rice"]),
        (fish_id, "Old fish", ["fish"], []),
    ]
    candidate_rows = [(suggestion_id, "Baked salmon", ["fish"]), (fish_id, "Old fish", ["fish"])]
    session = SimpleNamespace(
        execute=AsyncMock(side_effect=[_result(entry_rows), _result(recipe_rows), _result(candidate_rows)])
    )

    body = await get_meal_plan_insights(today=today.isoformat(), user=SimpleNamespace(), session=session, household_id=household_id)

    assert session.execute.await_count == 3
    assert set(body["periods"]) == {"7d", "30d", "3m", "6m", "12m"}
    tip = body["periods"]["30d"]["tip"]
    assert tip["key"] == "rareProteinSuggest"
    assert tip["recipes"] == [{"id": str(suggestion_id), "title": "Baked salmon"}, {"id": str(fish_id), "title": "Old fish"}]
    assert body["periods"]["30d"]["protein"] == [{"slug": "chicken", "count": 1}]


@pytest.mark.asyncio
async def test_route_skips_recipe_queries_when_no_entries() -> None:
    session = SimpleNamespace(execute=AsyncMock(return_value=_result([])))

    body = await get_meal_plan_insights(
        today=datetime.now(timezone.utc).date().isoformat(), user=SimpleNamespace(), session=session, household_id=uuid.uuid4()
    )

    session.execute.assert_awaited_once()
    assert body["periods"]["7d"]["tip"]["key"] == "noPlans"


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

    from api.routes.meal_plan.insights import _entries_statement, _suggestions_statement

    household_id = uuid.uuid4()
    entries_sql = str(_entries_statement(household_id, TODAY).compile(dialect=postgresql.dialect()))
    suggestions_sql = str(_suggestions_statement(household_id, ["fish"]).compile(dialect=postgresql.dialect()))

    assert "meal_plan_entries.household_id =" in entries_sql
    assert "recipe_households.household_id =" in suggestions_sql
    assert "&&" in suggestions_sql
