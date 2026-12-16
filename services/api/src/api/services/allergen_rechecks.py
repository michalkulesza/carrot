from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import CompoundSelect, Select, Text, exists, func, literal, or_, select, update
from sqlalchemy.dialects.postgresql import UUID as UUID_TYPE
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import async_session_maker
from api.models import (
    Household,
    HouseholdMember,
    Recipe,
    RecipeAllergenCheck,
    UserPreferences,
    recipe_households_table,
)
from api.routes.context import get_scope_key
from api.services import ai_consent
from api.services import gemini as gemini_svc
from api.services import linked_recipes
from api.services.allergen_keys import (
    EMPTY_FLAG,
    checked_flag,
    components_fully_checked,
    flag_at,
    rekeyed_components,
    stale_lines,
)
from api.services.monitoring import job_sentry_scope, report_service_failure

log = logging.getLogger(__name__)

PENDING = "pending"
RUNNING = "running"
SUCCEEDED = "succeeded"
FAILED = "failed"

CHECKING = "checking"
MAX_ATTEMPTS = 3
RETRY_BACKOFF = (timedelta(seconds=30), timedelta(minutes=2))


@dataclass(frozen=True)
class ImportAudience:
    avoids_anything: bool
    active_allergens: frozenset[str]
    auto_substitute: bool


async def enqueue_recipe_allergen_checks(session: AsyncSession, recipe_ids: list[uuid.UUID]) -> None:
    """Coalesce duplicate requests while retaining a newer request made mid-check."""
    if not recipe_ids:
        return

    now = datetime.utcnow()
    statement = pg_insert(RecipeAllergenCheck).values([
        {"recipe_id": recipe_id, "status": PENDING, "revision": 1, "requested_at": now, "attempts": 0}
        for recipe_id in dict.fromkeys(recipe_ids)
    ])
    await session.execute(statement.on_conflict_do_update(
        index_elements=["recipe_id"],
        set_={
            "status": PENDING,
            "revision": RecipeAllergenCheck.revision + 1,
            "requested_at": now,
            "completed_at": None,
            "last_error": None,
            "attempts": 0,
            "next_attempt_at": None,
        },
    ))


def _has_allergens(column):
    return column.is_not(None) & column.cast(Text).not_in(("null", "[]"))


def _avoiding_households() -> Select:
    return select(Household.id).where(_has_allergens(Household.allergens))


def _avoiding_users() -> CompoundSelect:
    """Users with personal allergens plus every member of a household that avoids something."""
    return select(UserPreferences.user_id).where(_has_allergens(UserPreferences.personal_allergens)).union(
        select(HouseholdMember.user_id).where(HouseholdMember.household_id.in_(_avoiding_households()))
    )


async def _audience_avoids(session: AsyncSession, user_id: uuid.UUID | None, household_id: uuid.UUID | None) -> bool:
    avoiding_users = _avoiding_users()
    conditions = []
    if user_id is not None:
        conditions.append(literal(user_id, UUID_TYPE(as_uuid=True)).in_(avoiding_users))
    if household_id is not None:
        conditions.append(literal(household_id, UUID_TYPE(as_uuid=True)).in_(_avoiding_households()))
        conditions.append(exists().where(
            HouseholdMember.household_id == household_id, HouseholdMember.user_id.in_(avoiding_users),
        ))
    return bool(conditions) and bool(await session.scalar(select(or_(*conditions))))


async def _directly_avoiding(session: AsyncSession, recipe_ids: Iterable[uuid.UUID]) -> set[uuid.UUID]:
    """Recipes whose own author, households or household members avoid something, in one query."""
    ids = list(recipe_ids)
    avoiding_users = _avoiding_users()
    shares = recipe_households_table
    authored = select(Recipe.id).where(Recipe.id.in_(ids), Recipe.author_id.in_(avoiding_users))
    shared = select(shares.c.recipe_id).where(
        shares.c.recipe_id.in_(ids),
        or_(
            shares.c.household_id.in_(_avoiding_households()),
            exists().where(HouseholdMember.household_id == shares.c.household_id, HouseholdMember.user_id.in_(avoiding_users)),
        ),
    )
    return set((await session.scalars(authored.union(shared))).all())


async def avoiding_recipe_ids(session: AsyncSession, recipe_ids: Iterable[uuid.UUID]) -> set[uuid.UUID]:
    """The recipes whose audience, or the audience of any recipe linking to them, has an allergy.

    Walks the link graph level by level, so the cost is a few queries per level, not per recipe.
    """
    roots = set(recipe_ids)
    avoiding: set[uuid.UUID] = set()
    seen: dict[uuid.UUID, set[uuid.UUID]] = {}
    frontier = {recipe_id: {recipe_id} for recipe_id in roots}
    while frontier:
        for node, node_roots in frontier.items():
            seen.setdefault(node, set()).update(node_roots)
        for node in await _directly_avoiding(session, frontier):
            avoiding |= frontier[node]

        undecided = {node: node_roots - avoiding for node, node_roots in frontier.items()}
        undecided = {node: node_roots for node, node_roots in undecided.items() if node_roots}
        parents = await linked_recipes.parent_recipe_ids_many(session, list(undecided))
        frontier = {}
        for node, node_roots in undecided.items():
            for parent in parents.get(node, []):
                unseen_roots = node_roots - seen.get(parent, set())
                if unseen_roots:
                    frontier.setdefault(parent, set()).update(unseen_roots)
    return avoiding


async def recipe_audience_avoids_anything(session: AsyncSession, recipe: Recipe) -> bool:
    return recipe.id in await avoiding_recipe_ids(session, [recipe.id])


async def active_allergens_for(
    session: AsyncSession, user_id: uuid.UUID | None, household_id: uuid.UUID | None,
) -> frozenset[str]:
    household = await session.get(Household, household_id) if household_id is not None else None
    preferences = await session.get(UserPreferences, user_id) if user_id is not None else None
    return frozenset((household.allergens if household else None) or []) | frozenset(
        (preferences.personal_allergens if preferences else None) or []
    )


async def import_audience(
    session: AsyncSession,
    user_id: uuid.UUID | None,
    household_id: uuid.UUID | None,
    parent_recipe_id: uuid.UUID | None = None,
) -> ImportAudience:
    avoids = await _audience_avoids(session, user_id, household_id)
    parent = await session.get(Recipe, parent_recipe_id) if parent_recipe_id is not None else None
    if not avoids and parent is not None:
        avoids = await recipe_audience_avoids_anything(session, parent)
    preferences = await session.get(UserPreferences, user_id) if user_id is not None else None
    return ImportAudience(
        avoids_anything=avoids,
        active_allergens=await active_allergens_for(session, user_id, household_id),
        auto_substitute=bool(preferences and preferences.auto_substitute),
    )


async def reimport_audience(session: AsyncSession, recipe: Recipe) -> ImportAudience:
    household_id = await session.scalar(
        select(recipe_households_table.c.household_id)
        .where(recipe_households_table.c.recipe_id == recipe.id)
        .order_by(recipe_households_table.c.added_at)
        .limit(1)
    )
    preferences = await session.get(UserPreferences, recipe.author_id) if recipe.author_id else None
    return ImportAudience(
        avoids_anything=await recipe_audience_avoids_anything(session, recipe),
        active_allergens=await active_allergens_for(session, recipe.author_id, household_id),
        auto_substitute=bool(preferences and preferences.auto_substitute),
    )


async def ensure_allergen_checks(
    session: AsyncSession, recipe_ids: Iterable[uuid.UUID], *, refresh_links: bool = False,
) -> int:
    """Queue a full check for each recipe whose audience avoids something and whose lines aren't all checked.

    `refresh_links` also queues recipes that only need their linked-recipe allergens re-resolved.
    """
    candidates: list[Recipe] = []
    visited: set[uuid.UUID] = set()
    pending = list(dict.fromkeys(recipe_ids))
    while pending:
        visited.update(pending)
        recipes = (await session.scalars(select(Recipe).where(Recipe.id.in_(pending)))).all()
        pending = []
        for recipe in recipes:
            # A linked child's audience includes this recipe's, so it may need a check too.
            pending.extend(child_id for child_id in _linked_child_ids(recipe.components or []) if child_id not in visited)
            if refresh_links or recipe.allergen_status == "unknown" or not recipe.allergens_complete:
                candidates.append(recipe)
        pending = list(dict.fromkeys(pending))
    if not candidates:
        return 0

    avoiding = await avoiding_recipe_ids(session, [recipe.id for recipe in candidates])
    to_check = [recipe for recipe in candidates if recipe.id in avoiding]
    await enqueue_recipe_allergen_checks(session, [recipe.id for recipe in to_check])
    for recipe in to_check:
        recipe.allergen_status = CHECKING
    return len(to_check)


def _linked_child_ids(components: list[dict]) -> list[uuid.UUID]:
    return [
        uuid.UUID(str(child_id))
        for component in components
        for child_id in component.get("linked_recipe_ids") or []
        if child_id
    ]


async def _household_avoids(session: AsyncSession, household_id: uuid.UUID) -> bool:
    return bool(await session.scalar(select(_avoiding_households().where(Household.id == household_id).exists())))


async def household_recipe_ids(session: AsyncSession, household_id: uuid.UUID) -> list[uuid.UUID]:
    return list((await session.scalars(
        select(recipe_households_table.c.recipe_id).where(recipe_households_table.c.household_id == household_id)
    )).all())


async def user_recipe_ids(session: AsyncSession, user_id: uuid.UUID) -> list[uuid.UUID]:
    household_ids = select(HouseholdMember.household_id).where(HouseholdMember.user_id == user_id)
    return list((await session.scalars(
        select(Recipe.id).where(
            (Recipe.author_id == user_id)
            | Recipe.id.in_(select(recipe_households_table.c.recipe_id).where(recipe_households_table.c.household_id.in_(household_ids)))
        ).distinct()
    )).all())


async def household_audience_recipe_ids(session: AsyncSession, household_id: uuid.UUID) -> list[uuid.UUID]:
    """Recipes in the household plus every member's own recipes, which members view with the household's allergens."""
    member_ids = select(HouseholdMember.user_id).where(HouseholdMember.household_id == household_id)
    authored = (await session.scalars(select(Recipe.id).where(Recipe.author_id.in_(member_ids)))).all()
    return list(dict.fromkeys([*await household_recipe_ids(session, household_id), *authored]))


async def ensure_after_joining(session: AsyncSession, household_id: uuid.UUID, user_id: uuid.UUID) -> int:
    recipe_ids = await household_recipe_ids(session, household_id)
    if await _household_avoids(session, household_id):
        own_recipe_ids = (await session.scalars(select(Recipe.id).where(Recipe.author_id == user_id))).all()
        recipe_ids = [*recipe_ids, *own_recipe_ids]
    return await ensure_allergen_checks(session, recipe_ids)


async def resolved_components_and_status(
    session: AsyncSession, components: list[dict], source_url: str | None,
) -> tuple[list[dict], str]:
    return await linked_recipes.resolve_linked_allergens(session, components, source_url)


async def settle_allergen_status(session: AsyncSession, recipe: Recipe) -> None:
    """Status right after an import save, where unresolved recipe links are still correctly "uncertain"."""
    components = rekeyed_components(list(recipe.components or []))
    recipe.components = components
    recipe.allergens_complete = components_fully_checked(components)
    if not await recipe_audience_avoids_anything(session, recipe):
        recipe.allergen_status = "unknown"
        return

    if recipe.allergens_complete:
        recipe.components, recipe.allergen_status = await resolved_components_and_status(session, components, recipe.source_url)
        return

    await ensure_allergen_checks(session, [recipe.id])


async def _publish_recipe_changed(session: AsyncSession, recipe_id: uuid.UUID) -> None:
    household_ids = (await session.scalars(
        select(recipe_households_table.c.household_id).where(recipe_households_table.c.recipe_id == recipe_id)
    )).all()
    for household_id in household_ids:
        await broadcaster.publish(get_scope_key("recipes", uuid.UUID(int=0), household_id), {
            "type": "recipe_changed", "id": str(recipe_id),
        })


async def _claim() -> tuple[uuid.UUID, int] | None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        job = await session.scalar(
            select(RecipeAllergenCheck)
            .where(
                RecipeAllergenCheck.status == PENDING,
                or_(RecipeAllergenCheck.next_attempt_at.is_(None), RecipeAllergenCheck.next_attempt_at <= now),
                ai_consent.recipe_owner_allows_ai_sql(RecipeAllergenCheck.recipe_id),
            )
            .order_by(RecipeAllergenCheck.requested_at)
            .with_for_update(skip_locked=True)
        )
        if job is None:
            return None
        job.status = RUNNING
        job.started_at = now
        await session.commit()
        return job.recipe_id, job.revision


async def _analyse_stale_lines(stale: list[tuple[int, int, str, str]]) -> dict[tuple[int, int], tuple[str, list[str]]]:
    """(component, line) -> (check key, allergens) with one Gemini call per component."""
    results: dict[tuple[int, int], tuple[str, list[str]]] = {}
    for component_index in dict.fromkeys(entry[0] for entry in stale):
        lines = [entry for entry in stale if entry[0] == component_index]
        flags = await gemini_svc.analyze_allergens([entry[2] for entry in lines])
        for (_, line_index, _, key), flag in zip(lines, flags):
            results[(component_index, line_index)] = (key, list(flag.allergens))
    return results


def _apply_line_results(components: list[dict], results: dict[tuple[int, int], tuple[str, list[str]]]) -> list[dict]:
    """Components with each analysed line's flag filled in, skipping lines edited while the check ran."""
    current_keys = {(ci, li): key for ci, li, _, key in stale_lines(components)}
    refreshed = []
    for component_index, component in enumerate(components):
        flags = []
        for line_index, _ in enumerate(component.get("ingredients") or []):
            previous = flag_at(component, line_index)
            result = results.get((component_index, line_index))
            if result is not None and current_keys.get((component_index, line_index)) == result[0]:
                flags.append(checked_flag(previous, result[1], result[0]))
            else:
                flags.append(previous or dict(EMPTY_FLAG))
        refreshed.append({**component, "ingredient_flags": flags})
    return refreshed


async def _process(recipe_id: uuid.UUID, revision: int) -> None:
    try:
        async with async_session_maker() as session:
            recipe = await session.get(Recipe, recipe_id)
            if recipe is None:
                return
            if not await ai_consent.owner_allows_ai(session, recipe.author_id):
                await _park(recipe_id)  # declined after the claim; resumes once the user agrees
                return
            stale = stale_lines(list(recipe.components or []))

        results = await _analyse_stale_lines(stale)

        async with async_session_maker() as session:
            job = await session.scalar(
                select(RecipeAllergenCheck).where(RecipeAllergenCheck.recipe_id == recipe_id).with_for_update()
            )
            recipe = await session.get(Recipe, recipe_id, with_for_update=True)
            if job is None or recipe is None:
                return

            refreshed = _apply_line_results(list(recipe.components or []), results)
            summary_before = (recipe.allergen_status, linked_recipes.recipe_allergens(recipe.components or []))
            recipe.allergens_complete = components_fully_checked(refreshed)
            recipe.components, recipe.allergen_status = await resolved_components_and_status(session, refreshed, recipe.source_url)
            summary_after = (recipe.allergen_status, linked_recipes.recipe_allergens(recipe.components))
            if summary_before != summary_after:
                # Only a changed summary propagates, which stops A <-> B links from rechecking forever.
                await ensure_allergen_checks(session, await linked_recipes.parent_recipe_ids(session, recipe_id), refresh_links=True)

            if recipe.allergens_complete:
                job.status = SUCCEEDED
                job.completed_at = datetime.utcnow()
                job.last_error = None
            else:
                recipe.allergen_status = CHECKING
                job.status = PENDING
                job.requested_at = datetime.utcnow()
            await session.commit()
            await _publish_recipe_changed(session, recipe_id)
    except Exception as error:
        log.warning("Allergen check failed for recipe %s: %s", recipe_id, type(error).__name__)
        report_service_failure("allergen_recheck", error=error)
        await _record_failure(recipe_id, revision, error)


async def _park(recipe_id: uuid.UUID) -> None:
    """Put a claimed check back to pending without burning an attempt; the claim query skips it while AI is declined."""
    async with async_session_maker() as session:
        await session.execute(
            update(RecipeAllergenCheck)
            .where(RecipeAllergenCheck.recipe_id == recipe_id, RecipeAllergenCheck.status == RUNNING)
            .values(status=PENDING, started_at=None)
        )
        await session.commit()


async def _record_failure(recipe_id: uuid.UUID, revision: int, error: Exception) -> None:
    async with async_session_maker() as session:
        job = await session.scalar(select(RecipeAllergenCheck).where(RecipeAllergenCheck.recipe_id == recipe_id).with_for_update())
        if job is None or job.revision != revision:
            return

        job.attempts += 1
        job.last_error = type(error).__name__
        if job.attempts < MAX_ATTEMPTS:
            job.status = PENDING
            job.next_attempt_at = datetime.utcnow() + RETRY_BACKOFF[job.attempts - 1]
            await session.commit()
            return

        job.status = FAILED
        job.completed_at = datetime.utcnow()
        recipe = await session.get(Recipe, recipe_id, with_for_update=True)
        if recipe is not None:
            recipe.allergen_status = "uncertain"
        await session.commit()
        await _publish_recipe_changed(session, recipe_id)


async def worker_loop(poll_interval_seconds: float) -> None:
    while True:
        claimed = await _claim()
        if claimed is None:
            await asyncio.sleep(poll_interval_seconds)
            continue
        with job_sentry_scope("allergen_recheck"):
            await _process(*claimed)


async def recover_running_jobs() -> None:
    """A worker may be restarted while Gemini is running; make those jobs claimable again."""
    async with async_session_maker() as session:
        await session.execute(
            update(RecipeAllergenCheck)
            .where(RecipeAllergenCheck.status == RUNNING)
            .values(status=PENDING, requested_at=datetime.utcnow(), started_at=None)
        )
        await session.commit()


async def publish_checking_recipes_changed(session: AsyncSession, author_id: uuid.UUID) -> None:
    """After the author's AI consent changes, tell household clients to refetch the recipes shown as checking."""
    recipe_ids = (await session.scalars(
        select(Recipe.id).where(Recipe.author_id == author_id, Recipe.allergen_status == CHECKING)
    )).all()
    for recipe_id in recipe_ids:
        await _publish_recipe_changed(session, recipe_id)


async def household_recheck_status(session: AsyncSession, household_id: uuid.UUID) -> dict[str, int | bool]:
    rows = (await session.execute(
        select(RecipeAllergenCheck.status, func.count())
        .join(recipe_households_table, recipe_households_table.c.recipe_id == RecipeAllergenCheck.recipe_id)
        .where(
            recipe_households_table.c.household_id == household_id,
            # Held checks (author declined AI) are not progress; counting them would keep clients polling forever.
            or_(RecipeAllergenCheck.status != PENDING, ai_consent.recipe_owner_allows_ai_sql(RecipeAllergenCheck.recipe_id)),
        )
        .group_by(RecipeAllergenCheck.status)
    )).all()
    counts = {status: count for status, count in rows}
    pending = counts.get(PENDING, 0)
    running = counts.get(RUNNING, 0)
    failed = counts.get(FAILED, 0)
    completed = counts.get(SUCCEEDED, 0)
    return {"total": pending + running + failed + completed, "pending": pending, "running": running, "failed": failed, "completed": completed, "done": pending + running == 0}
