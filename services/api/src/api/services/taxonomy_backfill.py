from __future__ import annotations

import asyncio
import logging
import uuid
from collections import defaultdict
from collections.abc import Awaitable, Callable, Collection
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import async_session_maker
from api.models import ImportJob, ImportJobStatus, Recipe
from api.services import ai_consent
from api.services import gemini as gemini_svc
from api.services.monitoring import report_service_failure
from api.services.taxonomy_guards import guard_auto_taxonomy
from api.services.taxonomy_migration import legacy_tags_pending
from api.taxonomy import LIST_GROUPS, RecipeTaxonomy, normalize_taxonomy

log = logging.getLogger(__name__)

MAX_ATTEMPTS = 3
DEFAULT_BATCH_SIZE = 10
BATCH_SLEEP_SECONDS = 5
MIGRATION_WAIT_SECONDS = 30
DRAINED_RECHECK_SECONDS = 3600
ALL_FAILED_BACKOFF_SECONDS = 60
STEP_TEXT_LIMIT = 1500

ASIAN_CUISINES = frozenset({"chinese", "japanese", "thai", "korean", "vietnamese", "indian"})
MEDITERRANEAN_CUISINES = frozenset({"italian", "greek", "spanish", "middle-eastern"})

Classifier = Callable[[dict[str, Any]], Awaitable[RecipeTaxonomy]]


@dataclass
class BackfillResult:
    processed: int
    remaining: int
    failed: int
    proposals: dict[uuid.UUID, RecipeTaxonomy] = field(default_factory=dict)


def merge_taxonomy(current: RecipeTaxonomy, proposed: RecipeTaxonomy, legacy_names: Collection[str]) -> RecipeTaxonomy:
    hints = {name.strip().lower() for name in legacy_names}
    constraint: set[str] = set()
    if "asian" in hints:
        constraint |= ASIAN_CUISINES
    if "mediterranean" in hints:
        constraint |= MEDITERRANEAN_CUISINES

    merged: dict[str, Any] = {"dish_type": current.dish_type or proposed.dish_type}
    for group in LIST_GROUPS:
        kept = getattr(current, group)
        merged[group] = kept or getattr(proposed, group)

    if not current.cuisine and constraint:
        merged["cuisine"] = [slug for slug in proposed.cuisine if slug in constraint]

    return normalize_taxonomy(RecipeTaxonomy(**merged))


def recipe_ingredients(recipe: Recipe) -> list[str]:
    return [str(item) for component in recipe.components or [] for item in component.get("ingredients") or []]


def build_classification_payload(recipe: Recipe, legacy_names: Collection[str]) -> dict[str, Any]:
    ingredients = recipe_ingredients(recipe)
    steps = [str(step) for component in recipe.components or [] for step in component.get("steps") or []]

    payload: dict[str, Any] = {
        "title": recipe.title,
        "ingredients": ingredients,
        "steps": " ".join(steps)[:STEP_TEXT_LIMIT],
        "total_time_minutes": recipe.total_time_minutes,
        "current_taxonomy": recipe.taxonomy.model_dump(),
    }
    broad_cuisine_options = _broad_cuisine_options(legacy_names)
    if broad_cuisine_options:
        payload["cuisine_hint"] = {"previously_tagged": "broad regional cuisine", "pick_from": broad_cuisine_options}
    return payload


def _broad_cuisine_options(legacy_names: Collection[str]) -> list[str]:
    hints = {name.strip().lower() for name in legacy_names}
    options: set[str] = set()
    if "asian" in hints:
        options |= ASIAN_CUISINES
    if "mediterranean" in hints:
        options |= MEDITERRANEAN_CUISINES
    return sorted(options) + ["other"] if options else []


def eligible_filter():
    return (
        Recipe.taxonomy_version == 0,
        Recipe.taxonomy_user_edited.is_(False),
        Recipe.taxonomy_backfill_attempts < MAX_ATTEMPTS,
        ai_consent.user_allows_ai_sql(Recipe.author_id),
    )


async def count_remaining(session: AsyncSession) -> int:
    return await session.scalar(select(func.count()).select_from(Recipe).where(*eligible_filter())) or 0


async def _legacy_hints(session: AsyncSession, recipe_ids: list[uuid.UUID]) -> dict[uuid.UUID, set[str]]:
    if not recipe_ids or not await session.scalar(text("SELECT to_regclass('legacy_recipe_tags') IS NOT NULL")):
        return {}
    rows = await session.execute(
        text(
            "SELECT rt.recipe_id, lower(t.name) FROM legacy_recipe_tags rt "
            "JOIN legacy_tags t ON t.id = rt.tag_id WHERE rt.recipe_id = ANY(:ids)"
        ),
        {"ids": recipe_ids},
    )
    hints: dict[uuid.UUID, set[str]] = defaultdict(set)
    for recipe_id, name in rows:
        hints[recipe_id].add(name)
    return hints


async def _classify_all(
    recipes: list[Recipe],
    hints: dict[uuid.UUID, set[str]],
    classify: Classifier,
) -> tuple[dict[uuid.UUID, RecipeTaxonomy], list[uuid.UUID]]:
    async def one(recipe: Recipe) -> RecipeTaxonomy:
        legacy = hints.get(recipe.id, set())
        proposed = await classify(build_classification_payload(recipe, legacy))
        proposed = guard_auto_taxonomy(proposed, recipe_ingredients(recipe))
        return merge_taxonomy(recipe.taxonomy, proposed, legacy)

    outcomes = await asyncio.gather(*(one(recipe) for recipe in recipes), return_exceptions=True)

    proposals: dict[uuid.UUID, RecipeTaxonomy] = {}
    failed: list[uuid.UUID] = []
    for recipe, outcome in zip(recipes, outcomes):
        if isinstance(outcome, BaseException):
            if not isinstance(outcome, Exception):
                raise outcome
            log.warning("taxonomy_backfill recipe=%s failed=%s", recipe.id, type(outcome).__name__)
            report_service_failure("taxonomy_backfill", error=outcome)
            failed.append(recipe.id)
        else:
            proposals[recipe.id] = outcome
    return proposals, failed


async def backfill_batch(
    session: AsyncSession,
    batch_size: int = DEFAULT_BATCH_SIZE,
    *,
    classify: Classifier = gemini_svc.classify_taxonomy,
    dry_run: bool = False,
    exclude_ids: Collection[uuid.UUID] = (),
) -> BackfillResult:
    query = (
        select(Recipe)
        .where(*eligible_filter())
        .order_by(Recipe.taxonomy_backfill_attempts, Recipe.created_at.desc())
        .limit(batch_size)
    )
    if exclude_ids:
        query = query.where(Recipe.id.not_in(exclude_ids))
    recipes = list((await session.scalars(query)).all())
    session.expunge_all()
    await session.commit()

    if not recipes:
        return BackfillResult(0, await count_remaining(session), 0)

    hints = await _legacy_hints(session, [recipe.id for recipe in recipes])
    proposals, failed = await _classify_all(recipes, hints, classify)

    if dry_run:
        return BackfillResult(len(proposals), await count_remaining(session), len(failed), proposals)

    written = await _write_results(session, proposals, failed)
    return BackfillResult(written, await count_remaining(session), len(failed), proposals)


async def _write_results(
    session: AsyncSession,
    proposals: dict[uuid.UUID, RecipeTaxonomy],
    failed: list[uuid.UUID],
) -> int:
    claimed = set((await session.scalars(
        select(Recipe.id)
        .where(Recipe.id.in_([*proposals, *failed]), *eligible_filter())
        .with_for_update(skip_locked=True)
    )).all())

    written = 0
    for recipe_id, taxonomy in proposals.items():
        if recipe_id not in claimed:
            continue
        await session.execute(
            update(Recipe)
            .where(Recipe.id == recipe_id)
            .values(
                **taxonomy.model_dump(),
                taxonomy_version=1,
                updated_at=Recipe.updated_at,
            )
            .execution_options(synchronize_session=False)
        )
        written += 1

    failed_claimed = [recipe_id for recipe_id in failed if recipe_id in claimed]
    if failed_claimed:
        await session.execute(
            update(Recipe)
            .where(Recipe.id.in_(failed_claimed))
            .values(
                taxonomy_backfill_attempts=Recipe.taxonomy_backfill_attempts + 1,
                updated_at=Recipe.updated_at,
            )
            .execution_options(synchronize_session=False)
        )

    await session.commit()
    return written


async def reset_failed_attempts(session: AsyncSession) -> int:
    result = await session.execute(
        update(Recipe)
        .where(Recipe.taxonomy_version == 0, Recipe.taxonomy_backfill_attempts > 0)
        .values(taxonomy_backfill_attempts=0, updated_at=Recipe.updated_at)
        .execution_options(synchronize_session=False)
    )
    await session.commit()
    return result.rowcount or 0


async def _import_jobs_active(session: AsyncSession) -> bool:
    return await session.scalar(
        select(ImportJob.id)
        .where(ImportJob.status.in_([ImportJobStatus.PENDING, ImportJobStatus.RUNNING]))
        .limit(1)
    ) is not None


async def backfill_tick(
    *,
    session_maker=async_session_maker,
    classify: Classifier = gemini_svc.classify_taxonomy,
    batch_size: int = DEFAULT_BATCH_SIZE,
) -> tuple[float, bool]:
    async with session_maker() as session:
        if await legacy_tags_pending(session):
            return MIGRATION_WAIT_SECONDS, False

        if await _import_jobs_active(session):
            return BATCH_SLEEP_SECONDS, False

        result = await backfill_batch(session, batch_size, classify=classify)

    log.info(
        "taxonomy_backfill processed=%d remaining=%d failed=%d",
        result.processed, result.remaining, result.failed,
    )
    if result.remaining == 0:
        return DRAINED_RECHECK_SECONDS, True
    if result.processed == 0 and result.failed > 0:
        return ALL_FAILED_BACKOFF_SECONDS, False
    return BATCH_SLEEP_SECONDS, False


async def run_taxonomy_backfill() -> None:
    if not settings.taxonomy_backfill_enabled:
        log.info("taxonomy_backfill disabled")
        return

    announced_drained = False
    while True:
        try:
            delay, drained = await backfill_tick()
        except Exception as error:
            log.warning("taxonomy_backfill tick failed: %s", type(error).__name__)
            report_service_failure("taxonomy_backfill", error=error)
            delay, drained = ALL_FAILED_BACKOFF_SECONDS, False

        if drained and not announced_drained:
            log.info("taxonomy_backfill remaining=0 idle")
        announced_drained = drained
        await asyncio.sleep(delay)
