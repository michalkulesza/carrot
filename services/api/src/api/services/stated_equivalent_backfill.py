"""One-off backfill: move bracketed metric amounts out of stored ingredient lines into `stated_equivalents`.

"1/2 cup (120 ml) butter" becomes the line "1/2 cup butter" plus the equivalent {per_unit: cup, amount: 240,
unit: ml}; the metric/imperial lines and conversions of the changed lines are rebuilt from it. Cup conversions for
other changed lines use the ingredient_conversions table only; Gemini is never called.

It is idempotent (a second run finds no brackets), never bumps `edit_version` or `updated_at`, and skips a recipe
that is currently edit-locked.

Run it manually on prod after the deploy, from services/api:

    uv run python scripts/backfill_stated_equivalents.py --dry-run      # counts and samples, writes nothing
    uv run python scripts/backfill_stated_equivalents.py                # every recipe
    uv run python scripts/backfill_stated_equivalents.py <recipe-id>... # only these recipes

The edit locks live in the API process's memory, so a script run from another process cannot see them; run it when
nobody is editing, or from inside the API process.
"""

import logging
import uuid
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from sqlalchemy import select, update

from api.database import async_session_maker
from api.models import Recipe
from api.services.cup_resolver import load_cup_conversions
from api.services.ingredient_conversions import CupConversion, cup_ml_for_source, normalize_ingredient_name
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.stated_equivalents import extract_stated_equivalent, strip_stated_bracket, valid_equivalent
from api.services.variant_rebuild import convert_line, is_cup_line, original_conversions
from api.users import User  # noqa: F401 - registers the Recipe.author relationship

log = logging.getLogger(__name__)

SAMPLE_LIMIT = 10


@dataclass
class BackfillReport:
    recipes_changed: int = 0
    lines_changed: int = 0
    skipped_locked: int = 0
    samples: list[str] = field(default_factory=list)


def _at(values: list | None, index: int) -> Any:
    return values[index] if values is not None and index < len(values) else None


def _padded(values: list | None, fill: Any, lines: list[str]) -> list:
    """`values` extended to one entry per line; `fill` is a value, or the lines themselves for a line-text array."""
    result = list(values or [])
    for index in range(len(result), len(lines)):
        result.append(lines[index] if fill is lines else fill)
    return result


def _substituted(component: dict, index: int) -> bool:
    flag = _at(component.get("ingredient_flags"), index)
    return isinstance(flag, dict) and bool(flag.get("substitute_applied"))


def _extracted_lines(component: dict, cup_ml: Decimal) -> list[tuple[str, dict | None, bool]]:
    """Per line: (clean line, equivalent, changed). A line without a bracket keeps its stored equivalent."""
    lines = []
    for index, line in enumerate(component.get("ingredients") or []):
        stored = valid_equivalent(_at(component.get("stated_equivalents"), index))
        if _substituted(component, index):
            lines.append((line, stored, False))
            continue
        clean, found = extract_stated_equivalent(line, cup_ml)
        lines.append((clean, found or stored, clean != line))
    return lines


def _cup_names(lines: list[str]) -> set[str]:
    return {name for line in lines if is_cup_line(line) and (name := normalize_ingredient_name(line))}


def backfill_component(
    component: dict, cup_ml: Decimal, conversions: dict[str, CupConversion] | None = None,
) -> tuple[dict, list[str]] | None:
    """The component with its brackets extracted and the changed lines' variants rebuilt, plus before -> after
    samples; None when nothing changes."""
    extracted = _extracted_lines(component, cup_ml)
    shopping = component.get("shopping_list_ingredients")
    clean_shopping = [strip_stated_bracket(line) for line in shopping] if shopping is not None else None
    changed = [index for index, (_, _, was_changed) in enumerate(extracted) if was_changed]
    if not changed and clean_shopping == shopping:
        return None

    updated = dict(component)
    updated["ingredients"] = [line for line, _, _ in extracted]
    updated["stated_equivalents"] = [equivalent for _, equivalent, _ in extracted]
    if clean_shopping is not None:
        updated["shopping_list_ingredients"] = clean_shopping

    ingredients = component.get("ingredients") or []
    variant_fields = {
        "metric_ingredients": _padded(component.get("metric_ingredients"), ingredients, ingredients),
        "imperial_ingredients": _padded(component.get("imperial_ingredients"), ingredients, ingredients),
        "metric_ingredient_conversions": _padded(component.get("metric_ingredient_conversions"), None, ingredients),
        "imperial_ingredient_conversions": _padded(component.get("imperial_ingredient_conversions"), None, ingredients),
    }
    for index in changed:
        clean, equivalent, _ = extracted[index]
        converted = convert_line(clean, conversions, cup_ml, equivalent)
        for field, value in zip(variant_fields, (
            converted.metric_line, converted.imperial_line, converted.metric_conversion, converted.imperial_conversion,
        )):
            variant_fields[field][index] = value
    updated.update(variant_fields)
    updated["original_ingredient_conversions"] = original_conversions(
        variant_fields["metric_ingredient_conversions"], updated["stated_equivalents"],
    )
    samples = [f"{ingredients[index]!r} -> {extracted[index][0]!r} {extracted[index][1]}" for index in changed]
    return updated, samples


async def _backfill_recipe(recipe_id: uuid.UUID, dry_run: bool, report: BackfillReport) -> None:
    async with async_session_maker() as session:
        recipe = (await session.execute(
            select(Recipe).where(Recipe.id == recipe_id).with_for_update()
        )).scalar_one_or_none()
        if recipe is None:
            return
        if recipe_edit_locks.is_locked(recipe.id):
            report.skipped_locked += 1
            log.info("Skipped recipe %s: it is being edited", recipe.id)
            return

        cup_ml = cup_ml_for_source(recipe.source_url)
        components = []
        changed_lines = 0
        for component in recipe.components or []:
            pending = _extracted_lines(component, cup_ml)
            names = _cup_names([line for line, equivalent, changed in pending if changed and equivalent is None])
            conversions = await load_cup_conversions(sorted(names)) if names else {}
            result = backfill_component(component, cup_ml, conversions)
            if result is None:
                components.append(component)
                continue
            components.append(result[0])
            changed_lines += len(result[1])
            report.samples.extend(result[1][:max(0, SAMPLE_LIMIT - len(report.samples))])
        if changed_lines == 0 and components == (recipe.components or []):
            return
        report.recipes_changed += 1
        report.lines_changed += changed_lines
        if dry_run:
            return
        # Not a user edit: edit_version stays, and updated_at is set to itself to skip its onupdate bump.
        await session.execute(
            update(Recipe).where(Recipe.id == recipe.id).values(components=components, updated_at=Recipe.updated_at)
        )
        await session.commit()


async def backfill_stated_equivalents(
    recipe_ids: list[uuid.UUID] | None = None, dry_run: bool = False,
) -> BackfillReport:
    report = BackfillReport()
    async with async_session_maker() as session:
        query = select(Recipe.id)
        if recipe_ids:
            query = query.where(Recipe.id.in_(recipe_ids))
        ids = list((await session.execute(query)).scalars())
    for recipe_id in ids:
        await _backfill_recipe(recipe_id, dry_run, report)
    log.info(
        "%s%d recipes, %d lines changed, %d skipped (locked)", "Dry run: " if dry_run else "",
        report.recipes_changed, report.lines_changed, report.skipped_locked,
    )
    return report
