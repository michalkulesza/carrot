"""Backfill: move bracketed metric amounts out of stored ingredient lines into `stated_equivalents`.

"1/2 cup (120 ml) butter" becomes the line "1/2 cup butter" plus the equivalent {per_unit: cup, amount: 240,
unit: ml}; the metric/imperial lines and conversions of the changed lines are rebuilt from it. Cup conversions for
other changed lines use the ingredient_conversions table only; Gemini is never called.

It runs automatically in the background on API startup (`run_automatic_backfill`, started from `lifespan`) until the
`stated_equivalents_v1` marker in `data_migrations` is set, so nothing needs running by hand after a deploy. Recipes
are processed in small batches with a pause between them. A recipe that is edit-locked, or saved by a user while it
was being processed, is deferred and retried every few minutes until none are left; only then is the marker set.
A restart mid-way simply runs it again.

It is idempotent (a second run finds no brackets) and never bumps `edit_version` or `updated_at`. Each write is
guarded by `edit_version`, so a live save is never overwritten.

`scripts/backfill_stated_equivalents.py` is only for dry runs and debugging; the edit locks live in the API
process's memory, so a script run from another process cannot see them:

    uv run python scripts/backfill_stated_equivalents.py --dry-run      # counts and samples, writes nothing
    uv run python scripts/backfill_stated_equivalents.py <recipe-id>... # only these recipes
"""

import asyncio
import logging
import uuid
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import async_session_maker
from api.models import Recipe
from api.services import data_migrations
from api.services.cup_resolver import load_cup_conversions
from api.services.ingredient_conversions import CupConversion, cup_ml_for_source, normalize_ingredient_name
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.stated_equivalents import extract_stated_equivalent, strip_stated_bracket, valid_equivalent
from api.services.variant_rebuild import convert_line, is_cup_line, original_conversions
from api.users import User  # noqa: F401 - registers the Recipe.author relationship

log = logging.getLogger(__name__)

SAMPLE_LIMIT = 10
MIGRATION_NAME = "stated_equivalents_v1"
BATCH_SIZE = 50
BATCH_PAUSE_SECONDS = 0.5
LOCKED_RETRY_SECONDS = 300


@dataclass
class BackfillReport:
    recipes_changed: int = 0
    lines_changed: int = 0
    skipped_locked: int = 0
    skipped_conflict: int = 0
    deferred_ids: list[uuid.UUID] = field(default_factory=list)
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


async def _write_components(session: AsyncSession, recipe: Recipe, components: list[dict]) -> bool:
    """Save `components` only if the recipe is still at the `edit_version` that was read; False when a save landed."""
    # Not a user edit: edit_version stays, and updated_at is set to itself to skip its onupdate bump.
    result = await session.execute(
        update(Recipe)
        .where(Recipe.id == recipe.id, Recipe.edit_version == recipe.edit_version)
        .values(components=components, updated_at=Recipe.updated_at)
    )
    return result.rowcount > 0


async def _backfill_recipe(session: AsyncSession, recipe_id: uuid.UUID, dry_run: bool, report: BackfillReport) -> None:
    """Process one recipe; a locked recipe or one that keeps changing under us is deferred in `report`."""
    for attempt in range(2):
        recipe = (await session.execute(
            select(Recipe).where(Recipe.id == recipe_id).execution_options(populate_existing=True)
        )).scalar_one_or_none()
        if recipe is None:
            return
        if recipe_edit_locks.is_locked(recipe.id):
            report.skipped_locked += 1
            report.deferred_ids.append(recipe.id)
            log.info("Skipped recipe %s: it is being edited", recipe.id)
            return

        cup_ml = cup_ml_for_source(recipe.source_url)
        components = []
        changed_lines = 0
        samples: list[str] = []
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
            samples.extend(result[1])
        if changed_lines == 0 and components == (recipe.components or []):
            return
        if not dry_run and not await _write_components(session, recipe, components):
            continue  # a save landed after the read: re-read once and recompute
        report.recipes_changed += 1
        report.lines_changed += changed_lines
        report.samples.extend(samples[:max(0, SAMPLE_LIMIT - len(report.samples))])
        return
    report.skipped_conflict += 1
    report.deferred_ids.append(recipe_id)
    log.info("Deferred recipe %s: it was saved while being processed", recipe_id)


async def backfill_stated_equivalents(
    recipe_ids: list[uuid.UUID] | None = None,
    dry_run: bool = False,
    batch_size: int = BATCH_SIZE,
    batch_pause: float = 0,
) -> BackfillReport:
    """Backfill the given recipes (all when None), `batch_size` per transaction with `batch_pause` seconds between."""
    report = BackfillReport()
    async with async_session_maker() as session:
        query = select(Recipe.id)
        if recipe_ids:
            query = query.where(Recipe.id.in_(recipe_ids))
        ids = list((await session.execute(query)).scalars())
    for start in range(0, len(ids), batch_size):
        if start:
            await asyncio.sleep(batch_pause)
        async with async_session_maker() as session:
            for recipe_id in ids[start:start + batch_size]:
                await _backfill_recipe(session, recipe_id, dry_run, report)
            if not dry_run:
                await session.commit()
        log.info("Stated equivalents backfill: %d/%d recipes processed", min(start + batch_size, len(ids)), len(ids))
    log.info(
        "%s%d recipes, %d lines changed, %d deferred (%d locked, %d conflicting)", "Dry run: " if dry_run else "",
        report.recipes_changed, report.lines_changed, len(report.deferred_ids),
        report.skipped_locked, report.skipped_conflict,
    )
    return report


async def run_automatic_backfill(
    batch_size: int = BATCH_SIZE,
    batch_pause: float = BATCH_PAUSE_SECONDS,
    retry_interval: float = LOCKED_RETRY_SECONDS,
) -> None:
    """Run the backfill unless already marked done; retry deferred recipes until none are left, then mark done.

    Cancellation propagates and leaves the run unmarked, so the next startup runs it again.
    """
    try:
        if await data_migrations.is_done(MIGRATION_NAME):
            return
        log.info("Stated equivalents backfill: starting")
        report = await backfill_stated_equivalents(batch_size=batch_size, batch_pause=batch_pause)
        while report.deferred_ids:
            log.info(
                "Stated equivalents backfill: %d recipes deferred, retrying in %ss", len(report.deferred_ids), retry_interval,
            )
            await asyncio.sleep(retry_interval)
            report = await backfill_stated_equivalents(report.deferred_ids, batch_size=batch_size, batch_pause=batch_pause)
        await data_migrations.mark_done(MIGRATION_NAME)
        log.info("Stated equivalents backfill: finished")
    except Exception:
        log.exception("Stated equivalents backfill failed; it will run again on the next startup")
