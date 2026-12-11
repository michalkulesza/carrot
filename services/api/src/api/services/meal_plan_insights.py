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
MAX_TIP_RECIPES = 2
RARE_PROTEIN_MIN_PERIODS = frozenset({"30d", "3m", "6m", "12m"})
LONG_PERIODS = frozenset({"3m", "6m", "12m"})


@dataclass(frozen=True)
class InsightRecipe:
    id: uuid.UUID
    title: str
    protein: Sequence[str]
    carb: Sequence[str]


@dataclass(frozen=True)
class SuggestionCandidate:
    """A library recipe that may be suggested; pass them ordered best-first ("not planned the longest")."""

    id: uuid.UUID
    title: str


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


def proteins_needing_suggestions(
    entries: Sequence[Entry], recipes: Mapping[uuid.UUID, InsightRecipe], today: date
) -> set[str]:
    """Proteins planned >= 2 times in 12m but <= 1 time in the last 30d (the route fetches library recipes for them)."""
    year = _recipe_dish_keys(_in_window(entries, "12m", today))
    month = _recipe_dish_keys(_in_window(entries, "30d", today))
    year_counts = _taxonomy_counts(year, recipes, "protein", PROTEINS)
    month_counts = _taxonomy_counts(month, recipes, "protein", PROTEINS)
    return {slug for slug, count in year_counts.items() if count >= 2 and month_counts[slug] <= 1}


def _recipe_dish_keys(entries: Iterable[Entry]) -> set[tuple[date, uuid.UUID]]:
    return {(entry.date, entry.recipe_id) for entry in entries if entry.recipe_id is not None}


def _tip(
    period: str,
    stats: dict,
    window_entries: Sequence[Entry],
    recipe_dishes: set[tuple[date, uuid.UUID]],
    recipes: Mapping[uuid.UUID, InsightRecipe],
    protein_counts: Counter[str],
    year_protein_counts: Counter[str],
    carb_counts: Counter[str],
    suggestions: Mapping[str, Sequence[SuggestionCandidate]],
) -> dict | None:
    days_total, days_planned = stats["days_total"], stats["days_planned"]

    if days_planned == 0:
        return {"key": "noPlans", "values": {}, "recipes": []}

    if period in RARE_PROTEIN_MIN_PERIODS:
        planned_ids = {recipe_id for _, recipe_id in recipe_dishes}
        rare = [
            (protein_counts[slug], -year_protein_counts[slug], PROTEINS.index(slug), slug)
            for slug in year_protein_counts
            if year_protein_counts[slug] >= 2 and protein_counts[slug] <= 1
        ]
        for count, _, _, slug in sorted(rare):
            candidates = [c for c in suggestions.get(slug, ()) if c.id not in planned_ids][:MAX_TIP_RECIPES]
            if candidates:
                return {
                    "key": "rareProteinSuggest",
                    "values": {"protein": slug, "count": count},
                    "recipes": [{"id": str(c.id), "title": c.title} for c in candidates],
                }

    ranked_carbs = _ranked(carb_counts, CARBS)
    if len(ranked_carbs) >= 2:
        (top_slug, top_count), (second_slug, second_count) = ranked_carbs[0], ranked_carbs[1]
        if top_count >= 3 and top_count >= 2 * second_count:
            return {
                "key": "carbDominance",
                "values": {"carb": top_slug, "count": top_count, "otherCarb": second_slug, "otherCount": second_count},
                "recipes": [],
            }

    if period in LONG_PERIODS and stats["takeaways"] >= 0.75 * days_total / 7:
        return {"key": "takeawayRate", "values": {"count": stats["takeaways"]}, "recipes": []}

    if period in LONG_PERIODS:
        per_recipe = Counter(recipe_id for _, recipe_id in recipe_dishes if recipe_id in recipes)
        if per_recipe:
            top_id, top_count = min(per_recipe.items(), key=lambda item: (-item[1], recipes[item[0]].title))
            if top_count >= 3:
                return {
                    "key": "topRecipe",
                    "values": {"dishes": stats["different_dishes"], "count": top_count},
                    "recipes": [{"id": str(top_id), "title": recipes[top_id].title}],
                }

    if period == "7d":
        ranked_proteins = _ranked(protein_counts, PROTEINS)
        if ranked_proteins and ranked_proteins[0][1] >= 2 and protein_counts["fish"] == 0:
            return {
                "key": "missingProtein",
                "values": {"protein": ranked_proteins[0][0], "count": ranked_proteins[0][1]},
                "recipes": [],
            }

    if days_planned / days_total < 0.5:
        return {"key": "planningGap", "values": {"planned": days_planned, "total": days_total}, "recipes": []}

    return None


def compute_insights(
    entries: Sequence[Entry],
    recipes: Mapping[uuid.UUID, InsightRecipe],
    today: date,
    suggestions: Mapping[str, Sequence[SuggestionCandidate]] | None = None,
) -> dict:
    """Build the response for all periods.

    `suggestions` maps a protein slug to library recipes (best-first) the household could plan for it;
    recipes planned in the period's window are filtered out here.
    """
    suggestions = suggestions or {}
    year_dishes = _recipe_dish_keys(_in_window(entries, "12m", today))
    year_protein_counts = _taxonomy_counts(year_dishes, recipes, "protein", PROTEINS)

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
        stats["tip"] = _tip(
            period, stats, window, recipe_dishes, recipes, protein_counts, year_protein_counts, carb_counts, suggestions
        )
        periods[period] = stats

    return {"periods": periods}
