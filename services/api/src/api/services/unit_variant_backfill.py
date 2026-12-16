"""Backfill recipe unit arrays and conversion metadata with deterministic conversions.

Cup conversions use the ingredient_conversions table only; Gemini is never called.
Without --force only components lacking conversion metadata or holding an unconverted cup line are regenerated.
"""

import logging
import uuid
from decimal import Decimal

from sqlalchemy import select

from api.database import async_session_maker
from api.models import Recipe
from api.services.cup_resolver import load_cup_conversions
from api.services.ingredient_conversions import (
    CupConversion, cup_ml_for_source, normalize_ingredient_name, parse_measured_ingredient,
)
from api.services.stated_equivalents import extract_stated_equivalent
from api.services.unit_variants import build_variants, convert_ingredient_with_metadata
from api.users import User  # noqa: F401 - registers the Recipe.author relationship

log = logging.getLogger(__name__)

INGREDIENT_FIELDS = (
    "metric_ingredients",
    "imperial_ingredients",
    "metric_ingredient_conversions",
    "imperial_ingredient_conversions",
)


def _cup_names(ingredients: list[str]) -> set[str]:
    names = set()
    for line in ingredients:
        parsed = parse_measured_ingredient(line)
        name = normalize_ingredient_name(line) if parsed.status == "parsed" and parsed.unit == "cup" else None
        if name:
            names.add(name)
    return names


def _has_unconverted_cup_line(component: dict) -> bool:
    metadata = component.get("metric_ingredient_conversions") or []
    flags = component.get("ingredient_flags") or []
    for index, line in enumerate(component.get("ingredients", [])):
        flag = flags[index] if index < len(flags) else None
        if flag and flag.get("substitute_applied"):
            continue
        if (index >= len(metadata) or metadata[index] is None) and _cup_names([line]):
            return True
    return False


def _needs_backfill(component: dict, force: bool) -> bool:
    if force or component.get("metric_ingredient_conversions") is None:
        return True
    return _has_unconverted_cup_line(component)


def _regenerate_component(
    component: dict, conversions: dict[str, CupConversion], cup_ml: Decimal,
) -> dict:
    ingredients = component.get("ingredients", [])
    steps = component.get("steps", [])
    generated = build_variants(
        ingredients, steps, cup_conversions=conversions, cup_ml=cup_ml,
        stated_equivalents=component.get("stated_equivalents"),
    )
    stored_equivalents = component.get("stated_equivalents") or []
    for index, line in enumerate(ingredients):
        if index < len(stored_equivalents) and stored_equivalents[index] is not None:
            continue
        # An amount the recipe states in the line itself wins over the cup table, as it does on import.
        clean, equivalent = extract_stated_equivalent(line, cup_ml)
        if equivalent is not None:
            generated["metric_ingredients"][index], generated["metric_ingredient_conversions"][index] = (
                convert_ingredient_with_metadata(clean, "metric", conversions, cup_ml, equivalent)
            )
    replace_steps = component.get("metric_steps") == component.get("imperial_steps") == steps
    updated = component.copy()
    flags = component.get("ingredient_flags") or []
    substituted = {index for index, flag in enumerate(flags) if flag and flag.get("substitute_applied")}

    for field in (*INGREDIENT_FIELDS, "original_ingredient_conversions"):
        if not substituted:
            updated[field] = generated[field]
            continue
        previous = component.get(field) or [None] * len(ingredients)
        updated[field] = [
            previous[index] if index in substituted and index < len(previous) else value
            for index, value in enumerate(generated[field])
        ]
    for field in ("metric_steps", "imperial_steps"):
        if not component.get(field) or replace_steps:
            updated[field] = generated[field]
    return updated


async def backfill_unit_variants(recipe_ids: list[uuid.UUID] | None = None, force: bool = False) -> int:
    updated_count = 0
    async with async_session_maker() as session:
        query = select(Recipe)
        if recipe_ids:
            query = query.where(Recipe.id.in_(recipe_ids))
        recipes = list((await session.execute(query)).scalars())
        missing = set(recipe_ids or []) - {recipe.id for recipe in recipes}
        if missing:
            raise RuntimeError("Recipes not found: " + ", ".join(map(str, sorted(missing, key=str))))

        for recipe in recipes:
            cup_ml = cup_ml_for_source(recipe.source_url)
            updated = []
            for component in recipe.components or []:
                if not _needs_backfill(component, force):
                    updated.append(component)
                    continue
                names = _cup_names(component.get("ingredients", []))
                conversions = await load_cup_conversions(sorted(names)) if names else {}
                for name in sorted(names - conversions.keys()):
                    log.warning("unresolved cup ingredient %r in recipe %s", name, recipe.id)
                updated.append(_regenerate_component(component, conversions, cup_ml))
            if updated != recipe.components:
                recipe.components = updated
                await session.commit()
                updated_count += 1
                log.info("Updated unit variants for recipe %s", recipe.id)
    return updated_count
