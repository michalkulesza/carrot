"""Resolve cup conversions for an extraction and rebuild its metric ingredient variants."""

import logging

from api.models import RecipeExtraction
from api.services.cup_resolver import resolve_cup_conversions
from api.services.ingredient_conversions import cup_ml_for_source
from api.services.ingredient_parser_v2 import parse_ingredient
from api.services.unit_variants import build_variants

log = logging.getLogger(__name__)


def _source_lines(extraction: RecipeExtraction) -> list[list[str]]:
    return [
        [
            " ".join(part for part in (
                ingredient.qty, ingredient.unit.value if ingredient.unit else None, ingredient.name,
            ) if part)
            for ingredient in component.ingredients
        ]
        for component in extraction.components
    ]


def _is_cup_line(line: str) -> bool:
    parsed = parse_ingredient(line)
    return parsed.status == "parsed" and parsed.unit == "cup"


async def apply_cup_conversions(
    extraction: RecipeExtraction, source_url: str | None, *, allow_llm: bool = True,
) -> None:
    try:
        lines_by_component = _source_lines(extraction)
        cup_lines = [line for lines in lines_by_component for line in lines if _is_cup_line(line)]
        if not cup_lines:
            return

        conversions = await resolve_cup_conversions(cup_lines, allow_llm=allow_llm)
        cup_ml = cup_ml_for_source(source_url)
        for component, lines in zip(extraction.components, lines_by_component):
            variants = build_variants(lines, component.steps, cup_conversions=conversions, cup_ml=cup_ml)
            component.metric_ingredients = variants["metric_ingredients"]
            component.imperial_ingredients = variants["imperial_ingredients"]
            component.metric_ingredient_conversions = variants["metric_ingredient_conversions"]
            component.imperial_ingredient_conversions = variants["imperial_ingredient_conversions"]
    except Exception:
        log.warning("Cup conversion failed; keeping existing unit variants", exc_info=True)
