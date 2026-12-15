"""Pure aggregation for GET /meal-plan/insights (no DB access)."""

import uuid
from collections import Counter
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from api.meal_plan_text import is_leftover, is_takeaway, normalize_quick_meal
from api.taxonomy import CARBS, PROTEINS

PERIOD_DAYS: dict[str, int] = {"7d": 7, "30d": 30, "3m": 91, "6m": 182, "12m": 365}

STRIP_PERIODS = frozenset({"7d", "30d"})
MAX_PROTEIN_BARS = 6
MAX_CARB_BARS = 5


@dataclass(frozen=True)
class InsightRecipe:
    id: uuid.UUID
    title: str
    protein: Sequence[str]
    carb: Sequence[str]


@dataclass(frozen=True)
class Entry:
    date: date
    recipe_id: uuid.UUID | None
    text: str | None


def window_start(period: str, today: date) -> date:
    return today - timedelta(days=PERIOD_DAYS[period] - 1)


def _in_window(entries: Iterable[Entry], period: str, today: date) -> list[Entry]:
    start = window_start(period, today)
    return [entry for entry in entries if start <= entry.date <= today]


def _taxonomy_counts(
    dish_keys: Iterable[tuple[date, uuid.UUID]],
    recipes: Mapping[uuid.UUID, InsightRecipe],
    attribute: str,
    order: Sequence[str],
) -> Counter[str]:
    counts: Counter[str] = Counter()
    for _, recipe_id in dish_keys:
        recipe = recipes.get(recipe_id)
        if recipe is None:
            continue
        for slug in set(getattr(recipe, attribute) or ()):
            if slug != "none" and slug in order:
                counts[slug] += 1
    return counts


def _ranked(counts: Counter[str], order: Sequence[str]) -> list[tuple[str, int]]:
    return sorted(counts.items(), key=lambda item: (-item[1], order.index(item[0])))


def _strip(entries: Iterable[Entry], period: str, today: date) -> str | None:
    if period not in STRIP_PERIODS:
        return None
    kinds: dict[date, str] = {}
    for entry in entries:
        if entry.recipe_id is not None:
            kinds[entry.date] = "r"
        elif kinds.get(entry.date) != "r":
            kinds[entry.date] = "q"
    start = window_start(period, today)
    return "".join(kinds.get(start + timedelta(days=offset), "n") for offset in range(PERIOD_DAYS[period]))


def _recipe_dish_keys(entries: Iterable[Entry]) -> set[tuple[date, uuid.UUID]]:
    return {(entry.date, entry.recipe_id) for entry in entries if entry.recipe_id is not None}


def compute_insights(
    entries: Sequence[Entry],
    recipes: Mapping[uuid.UUID, InsightRecipe],
    today: date,
) -> dict:
    """Build the response for all periods."""
    periods: dict[str, dict] = {}
    for period, days_total in PERIOD_DAYS.items():
        window = _in_window(entries, period, today)
        recipe_dishes = _recipe_dish_keys(window)
        text_dishes = {
            (entry.date, normalize_quick_meal(entry.text))
            for entry in window
            if entry.recipe_id is None and entry.text and normalize_quick_meal(entry.text)
        }
        takeaways = sum(1 for _, text in text_dishes if is_takeaway(text))
        eaten_texts = {text for _, text in text_dishes if not is_takeaway(text) and not is_leftover(text)}

        protein_counts = _taxonomy_counts(recipe_dishes, recipes, "protein", PROTEINS)
        carb_counts = _taxonomy_counts(recipe_dishes, recipes, "carb", CARBS)

        stats = {
            "days_total": days_total,
            "days_planned": len({entry.date for entry in window}),
            "different_dishes": len({recipe_id for _, recipe_id in recipe_dishes}) + len(eaten_texts),
            "takeaways": takeaways,
            "strip": _strip(window, period, today),
            "protein": [
                {"slug": slug, "count": count} for slug, count in _ranked(protein_counts, PROTEINS)[:MAX_PROTEIN_BARS]
            ],
            "carb": [{"slug": slug, "count": count} for slug, count in _ranked(carb_counts, CARBS)[:MAX_CARB_BARS]],
        }
        periods[period] = stats

    return {"periods": periods}
