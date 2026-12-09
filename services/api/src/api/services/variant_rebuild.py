"""Rebuild a recipe's metric/imperial display variants line by line when it is saved.

Lines and steps whose text is unchanged keep their stored variants; changed and new ones are converted
again. Cup lines are converted from the ingredient_conversions table only (no AI) so a save stays fast;
cup ingredients that missed the table are resolved afterwards by `schedule_cup_lookup`.
"""

import asyncio
import logging
import uuid
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from sqlalchemy import select, update

from api.broadcaster import broadcaster
from api.database import async_session_maker
from api.models import Recipe, SaveComponent
from api.services.cup_resolver import resolve_cup_conversions
from api.services.ingredient_conversions import US_CUP_ML, CupConversion, cup_ml_for_source, normalize_ingredient_name
from api.services.ingredient_parser_v2 import parse_ingredient
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.unit_variants import convert_ingredient_with_metadata, convert_step

log = logging.getLogger(__name__)

INGREDIENT_FIELDS = (
    "metric_ingredients", "imperial_ingredients",
    "metric_ingredient_conversions", "imperial_ingredient_conversions",
)
LOCK_POLL_SECONDS = 5.0
LOCK_MAX_WAIT_SECONDS = 15 * 60
_background_tasks: set[asyncio.Task] = set()


@dataclass(frozen=True)
class LineConversion:
    metric_line: str
    metric_conversion: dict[str, Any] | None
    imperial_line: str
    imperial_conversion: dict[str, Any] | None
    # Normalised name of a cup ingredient that needs a table entry to convert, else None.
    cup_miss: str | None


def is_cup_line(line: str) -> bool:
    parsed = parse_ingredient(line)
    return parsed.status == "parsed" and parsed.unit == "cup"


def convert_line(
    line: str, conversions: Mapping[str, CupConversion] | None = None, cup_ml: Decimal = US_CUP_ML,
) -> LineConversion:
    """The one ingredient-line converter shared by save, the background lookup and the preview endpoint."""
    metric_line, metric_conversion = convert_ingredient_with_metadata(line, "metric", conversions, cup_ml)
    imperial_line, imperial_conversion = convert_ingredient_with_metadata(line, "imperial", conversions, cup_ml)
    miss = normalize_ingredient_name(line) if metric_conversion is None and is_cup_line(line) else None
    if miss is not None and miss in (conversions or {}):
        miss = None  # in the table, but the line itself has no convertible amount
    return LineConversion(metric_line, metric_conversion, imperial_line, imperial_conversion, miss)


def match_lines(stored_lines: Sequence[str], new_lines: Sequence[str]) -> list[int | None]:
    """For each new line, the index of the stored line with the same text; each stored line is claimed once, in order."""
    unclaimed: dict[str, list[int]] = {}
    for index, line in enumerate(stored_lines):
        unclaimed.setdefault(line, []).append(index)
    return [unclaimed[line].pop(0) if unclaimed.get(line) else None for line in new_lines]


def _at(values: Sequence | None, index: int) -> Any:
    return values[index] if values is not None and index < len(values) else None


def _stored_ingredient(stored: dict, index: int) -> tuple[str, str, Any, Any] | None:
    metric, imperial = stored.get("metric_ingredients"), stored.get("imperial_ingredients")
    if metric is None or imperial is None or index >= len(metric) or index >= len(imperial):
        return None
    return (
        metric[index], imperial[index],
        _at(stored.get("metric_ingredient_conversions"), index),
        _at(stored.get("imperial_ingredient_conversions"), index),
    )


def changed_cup_lines(stored: dict, component: SaveComponent) -> list[str]:
    """Cup lines of `component` that rebuilding will convert (not text-matched to a stored line with variants)."""
    matches = match_lines(stored.get("ingredients") or [], component.ingredients)
    return [
        line for line, match in zip(component.ingredients, matches)
        if (match is None or _stored_ingredient(stored, match) is None) and is_cup_line(line)
    ]


def rebuild_ingredients(
    stored: dict, lines: Sequence[str], conversions: Mapping[str, CupConversion] | None, cup_ml: Decimal,
) -> tuple[dict[str, list], dict[str, str]]:
    """The four ingredient variant fields for `lines`, plus the cup misses as {normalised name: line}."""
    fields: dict[str, list] = {field: [] for field in INGREDIENT_FIELDS}
    misses: dict[str, str] = {}
    for line, match in zip(lines, match_lines(stored.get("ingredients") or [], lines)):
        kept = _stored_ingredient(stored, match) if match is not None else None
        if kept is not None:
            values = kept
        else:
            converted = convert_line(line, conversions, cup_ml)
            values = (
                converted.metric_line, converted.imperial_line,
                converted.metric_conversion, converted.imperial_conversion,
            )
            if converted.cup_miss is not None:
                misses.setdefault(converted.cup_miss, line)
        for field, value in zip(INGREDIENT_FIELDS, values):
            fields[field].append(value)
    return fields, misses


def rebuild_steps(stored: dict, steps: Sequence[str]) -> dict[str, list[str]]:
    metric_steps, imperial_steps = [], []
    stored_metric, stored_imperial = stored.get("metric_steps"), stored.get("imperial_steps")
    for step, match in zip(steps, match_lines(stored.get("steps") or [], steps)):
        if match is not None and stored_metric is not None and stored_imperial is not None \
                and match < len(stored_metric) and match < len(stored_imperial):
            metric_steps.append(stored_metric[match])
            imperial_steps.append(stored_imperial[match])
        else:
            metric_steps.append(convert_step(step, "metric"))
            imperial_steps.append(convert_step(step, "imperial"))
    return {"metric_steps": metric_steps, "imperial_steps": imperial_steps}


def edited_swapped_lines(stored: dict, component: SaveComponent) -> set[int]:
    """Indices of lines that carried an applied substitution in storage and whose text the user has since edited."""
    incoming = component.ingredient_flags or []
    stored_flags = stored.get("ingredient_flags") or []
    matches = match_lines(stored.get("ingredients") or [], component.ingredients)
    return {
        index for index, match in enumerate(matches)
        if match is None and index < len(incoming) and incoming[index].substitute_applied
        and isinstance(_at(stored_flags, index), dict) and stored_flags[index].get("substitute_applied")
    }


def cup_misses(lines: Sequence[str], conversions: Mapping[str, CupConversion]) -> dict[str, str]:
    """{normalised name: line} for the cup lines whose ingredient is not in `conversions`."""
    result: dict[str, str] = {}
    for line in lines:
        name = normalize_ingredient_name(line)
        if name is not None and name not in conversions:
            result.setdefault(name, line)
    return result


def schedule_cup_lookup(recipe_id: uuid.UUID, scope: str, miss_lines: Sequence[str]) -> None:
    """Resolve cup misses with AI in the background and fill the matching lines in; never blocks or fails the save."""
    if not miss_lines:
        return
    task = asyncio.create_task(run_cup_lookup(recipe_id, scope, list(miss_lines)))
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)


async def _wait_for_unlock(recipe_id: uuid.UUID) -> bool:
    waited = 0.0
    while recipe_edit_locks.is_locked(recipe_id):
        if waited >= LOCK_MAX_WAIT_SECONDS:
            return False
        await asyncio.sleep(LOCK_POLL_SECONDS)
        waited += LOCK_POLL_SECONDS
    return True


def fill_resolved_lines(
    components: list[dict], miss_lines: Sequence[str], conversions: Mapping[str, CupConversion], cup_ml: Decimal,
) -> tuple[list[dict], bool]:
    """Convert unconverted lines whose text is still one of `miss_lines`. Returns (components, changed)."""
    wanted = set(miss_lines)
    changed = False
    result = []
    for component in components:
        lines = component.get("ingredients") or []
        flags = component.get("ingredient_flags") or []
        targets = [
            index for index, line in enumerate(lines)
            if line in wanted and _stored_ingredient(component, index) is not None
            and _at(component.get("metric_ingredient_conversions"), index) is None
            and not (isinstance(_at(flags, index), dict) and flags[index].get("substitute_applied"))
        ]
        updated = dict(component)
        for field in INGREDIENT_FIELDS:
            updated[field] = list(component.get(field) or [])
        for index in targets:
            converted = convert_line(lines[index], conversions, cup_ml)
            if converted.metric_conversion is None:
                continue
            values = (
                converted.metric_line, converted.imperial_line,
                converted.metric_conversion, converted.imperial_conversion,
            )
            for field, value in zip(INGREDIENT_FIELDS, values):
                while len(updated[field]) <= index:
                    updated[field].append(None)
                updated[field][index] = value
            changed = True
        result.append(updated)
    return result, changed


async def run_cup_lookup(recipe_id: uuid.UUID, scope: str, miss_lines: list[str]) -> None:
    try:
        conversions = await resolve_cup_conversions(miss_lines, allow_llm=True)
        if not conversions:
            return
        if not await _wait_for_unlock(recipe_id):
            log.info("Cup lookup for recipe %s gave up waiting for the edit lock", recipe_id)
            return
        async with async_session_maker() as session:
            recipe = (await session.execute(
                select(Recipe).where(Recipe.id == recipe_id).with_for_update()
            )).scalar_one_or_none()
            if recipe is None:
                return
            components, changed = fill_resolved_lines(
                recipe.components or [], miss_lines, conversions, cup_ml_for_source(recipe.source_url),
            )
            if not changed:
                return
            # Not a user edit: edit_version stays, and updated_at is set to itself to skip its onupdate bump.
            await session.execute(
                update(Recipe).where(Recipe.id == recipe_id).values(components=components, updated_at=Recipe.updated_at)
            )
            await session.commit()
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})
    except Exception:
        log.warning("Background cup lookup failed for recipe %s", recipe_id, exc_info=True)
