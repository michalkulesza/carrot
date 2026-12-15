"""Resolve cup conversions for an extraction and rebuild its metric ingredient variants."""

import logging

from api.models import RecipeExtraction
from api.services.cup_resolver import resolve_cup_conversions
from api.services.ingredient_conversions import cup_ml_for_source
from api.services.ingredient_parser_v2 import parse_ingredient
from api.services.stated_equivalents import extract_stated_equivalent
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
    """Pull stated metric brackets out of the lines into `stated_equivalents`, then rebuild the unit variants
    (cup lines from the conversion table or AI, equivalents first)."""
    try:
        cup_ml = cup_ml_for_source(source_url)
        source_lines = _source_lines(extraction)
        extracted = [[extract_stated_equivalent(line, cup_ml) for line in lines] for lines in source_lines]
        has_equivalents = any(equivalent is not None for lines in extracted for _, equivalent in lines)
        cup_lines = [
            line for lines in extracted for line, equivalent in lines if equivalent is None and _is_cup_line(line)
        ]
        has_brackets = any(
            clean != raw for lines, raw_lines in zip(extracted, source_lines)
            for (clean, _), raw in zip(lines, raw_lines)
        )
        if not cup_lines and not has_equivalents and not has_brackets:
            return

        conversions = await resolve_cup_conversions(cup_lines, allow_llm=allow_llm) if cup_lines else {}
        for component, lines in zip(extraction.components, extracted):
            variants = build_variants(
                [line for line, _ in lines], component.steps, cup_conversions=conversions, cup_ml=cup_ml,
                stated_equivalents=[equivalent for _, equivalent in lines],
            )
            component.metric_ingredients = variants["metric_ingredients"]
            component.imperial_ingredients = variants["imperial_ingredients"]
            component.metric_ingredient_conversions = variants["metric_ingredient_conversions"]
            component.imperial_ingredient_conversions = variants["imperial_ingredient_conversions"]
            component.stated_equivalents = [equivalent for _, equivalent in lines]
            component.original_ingredient_conversions = variants["original_ingredient_conversions"]
    except Exception:
        log.warning("Cup conversion failed; keeping existing unit variants", exc_info=True)
