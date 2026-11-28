from __future__ import annotations

import logging
import uuid
from collections import defaultdict
from collections.abc import Iterable
from typing import Any

from sqlalchemy import bindparam, text, update
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncSession

from api.models import Recipe
from api.taxonomy import DISH_TYPES, GROUP_SLUGS, LIST_GROUPS, RecipeTaxonomy, normalize_taxonomy

log = logging.getLogger(__name__)

TAXONOMY_COLUMN_DDL = (
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS dish_type VARCHAR(20)",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS meal VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS diet VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS protein VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS carb VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS cuisine VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS method VARCHAR(20)[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS taxonomy_version SMALLINT NOT NULL DEFAULT 0",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS taxonomy_user_edited BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE recipes ADD COLUMN IF NOT EXISTS taxonomy_backfill_attempts SMALLINT NOT NULL DEFAULT 0",
)

DROPPED_LEGACY_NAMES = frozenset({"asian", "mediterranean", "quick", "medium", "long"})
SPECIAL_LEGACY_NAMES = frozenset({"dessert", "snack", "breakfast", "drink", "tofu"})


def _build_slug_lookup() -> dict[str, tuple[str, str]]:
    lookup: dict[str, tuple[str, str]] = {}
    for group in ("dish_type", *LIST_GROUPS):
        for slug in GROUP_SLUGS[group]:
            if slug == "none":
                continue
            for alias in {slug, slug.replace("-", " ")}:
                lookup.setdefault(alias, (group, slug))
    return lookup


_SLUG_LOOKUP = _build_slug_lookup()


def map_legacy_tag_names(names: Iterable[str]) -> RecipeTaxonomy:
    lowered = {name.strip().lower() for name in names}
    lowered -= DROPPED_LEGACY_NAMES

    dish_types: set[str] = set()
    values: dict[str, set[str]] = defaultdict(set)

    if "dessert" in lowered:
        dish_types.add("dessert")
    if "snack" in lowered:
        dish_types.add("snack")
        values["meal"].add("snack")
    if "drink" in lowered:
        dish_types.add("drink")
    if "tofu" in lowered:
        values["protein"].add("tofu-tempeh")
    if "breakfast" in lowered:
        values["meal"].add("breakfast")

    for name in lowered - SPECIAL_LEGACY_NAMES:
        target = _SLUG_LOOKUP.get(name)
        if target is None:
            continue
        group, slug = target
        if group == "dish_type":
            dish_types.add(slug)
        else:
            values[group].add(slug)

    if "breakfast" in lowered and not dish_types:
        dish_types.add("breakfast")

    dish_type = next((slug for slug in DISH_TYPES if slug in dish_types), None)
    return normalize_taxonomy(RecipeTaxonomy(
        dish_type=dish_type,
        **{group: list(values[group]) for group in LIST_GROUPS},
    ))


def build_migration_updates(rows: Iterable[tuple[uuid.UUID, str]]) -> list[dict[str, Any]]:
    names_by_recipe: dict[uuid.UUID, list[str]] = defaultdict(list)
    for recipe_id, name in rows:
        names_by_recipe[recipe_id].append(name)

    updates = []
    for recipe_id, names in names_by_recipe.items():
        taxonomy = map_legacy_tag_names(names)
        updates.append({"b_id": recipe_id, **taxonomy.model_dump()})
    return updates


async def add_taxonomy_columns(conn: AsyncConnection) -> None:
    for statement in TAXONOMY_COLUMN_DDL:
        await conn.execute(text(statement))


async def legacy_tags_pending(executor: AsyncConnection | AsyncSession) -> bool:
    return bool(await executor.scalar(text("SELECT to_regclass('recipe_tags') IS NOT NULL")))


async def run_taxonomy_migration(conn: AsyncConnection) -> bool:
    if not await legacy_tags_pending(conn):
        return False

    already_migrated = bool(await conn.scalar(text("SELECT to_regclass('legacy_recipe_tags') IS NOT NULL")))
    # A container on pre-taxonomy code recreated the old tables after the first run; only fold in untouched recipes.
    eligible = (
        " WHERE r.taxonomy_version = 0 AND r.taxonomy_user_edited = FALSE" if already_migrated else ""
    )
    rows = (await conn.execute(text(
        "SELECT rt.recipe_id, t.name FROM recipe_tags rt JOIN tags t ON t.id = rt.tag_id "
        "JOIN recipes r ON r.id = rt.recipe_id" + eligible
    ))).all()
    updates = build_migration_updates((row[0], row[1]) for row in rows)

    if updates:
        table = Recipe.__table__
        statement = (
            update(table)
            .where(table.c.id == bindparam("b_id"))
            .values(updated_at=table.c.updated_at)
        )
        await conn.execute(statement, updates)

    if already_migrated:
        await conn.execute(text(
            "INSERT INTO legacy_recipe_tags (recipe_id, tag_id) "
            "SELECT DISTINCT rt.recipe_id, lt.id FROM recipe_tags rt "
            "JOIN tags t ON t.id = rt.tag_id "
            "JOIN legacy_tags lt ON lower(lt.name) = lower(t.name) "
            "WHERE NOT EXISTS (SELECT 1 FROM legacy_recipe_tags l WHERE l.recipe_id = rt.recipe_id AND l.tag_id = lt.id)"
        ))
        await conn.execute(text("DROP TABLE recipe_tags"))
        await conn.execute(text("DROP TABLE IF EXISTS tags"))
    else:
        await conn.execute(text("ALTER TABLE recipe_tags RENAME TO legacy_recipe_tags"))
        await conn.execute(text("ALTER TABLE tags RENAME TO legacy_tags"))
    log.info("taxonomy_migration mapped_recipes=%d recreated_tables=%s", len(updates), already_migrated)
    return True
