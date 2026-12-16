"""Source-stated metric equivalents ("1/2 cup (120 ml) butter") kept as data instead of label text.

A stated equivalent is `{"per_unit": str, "amount": float, "unit": "ml" | "g"}`: the metric amount the source
gave for ONE `per_unit`. It is stored parallel to a component's `ingredients`.
"""

from __future__ import annotations

import math
import re
from collections.abc import Mapping
from decimal import Decimal
from typing import Any

from api.services.ingredient_conversions import SOURCE_UNITS, US_CUP_ML, find_restated_measure, normalize_ingredient_name
from api.services.ingredient_parser_v2 import IngredientParse, parse_ingredient
from api.services.unit_variants import VOLUME_ML, _is_consistent, _source_amount, volume_unit_ml

StatedEquivalent = dict[str, Any]

_MAX_AMOUNT = 1_000_000
_NUM = r"\d+(?:[.,]\d+)?"
_BRACKET = re.compile(
    rf"\(\s*(?:(?:about|approx(?:imately)?\.?|around|roughly|ca\.?|~)\s*)?(?P<amount>{_NUM})(?:\s*[-–]\s*{_NUM})?\s*"
    r"(?P<unit>ml|g|grams?|millilit(?:er|re)s?)\s*\)",
    re.I,
)
_RANGE = re.compile(r"\s*(?:-|–|—|\bto\b)\s*")
_DESCRIPTOR_WORDS = frozenset(
    "unsalted salted sweet fresh freshly melted softened chopped diced minced sliced grated shredded crumbled "
    "toasted sifted cold warm hot raw organic large small medium extra finely roughly coarsely thinly lightly "
    "good quality uncooked cooked drained rinsed washed ripe boneless skinless the a of".split()
)


def valid_equivalent(value: Any) -> StatedEquivalent | None:
    """A normalised copy of `value` when it has the right shape and unit, otherwise None."""
    if hasattr(value, "model_dump"):
        value = value.model_dump()
    if not isinstance(value, Mapping):
        return None
    per_unit, amount, unit = value.get("per_unit"), value.get("amount"), value.get("unit")
    if per_unit not in VOLUME_ML or unit not in ("ml", "g") or isinstance(amount, bool):
        return None
    if not isinstance(amount, (int, float)) or not math.isfinite(amount) or not 0 < amount < _MAX_AMOUNT:
        return None
    return {"per_unit": per_unit, "amount": float(amount), "unit": unit}


def equivalents_match(first: Any, second: Any) -> bool:
    a, b = valid_equivalent(first), valid_equivalent(second)
    if a is None or b is None:
        return a is None and b is None
    return a["per_unit"] == b["per_unit"] and a["unit"] == b["unit"] and math.isclose(a["amount"], b["amount"], rel_tol=1e-6)


def rescale_equivalent(equivalent: StatedEquivalent, unit: str, cup_ml: Decimal = US_CUP_ML) -> StatedEquivalent | None:
    """The same ratio per one `unit` instead, through ml. None when either unit is not a volume unit."""
    before, after = volume_unit_ml(equivalent["per_unit"], cup_ml), volume_unit_ml(unit, cup_ml)
    if before is None or after is None:
        return None
    amount = Decimal(str(equivalent["amount"])) * after / before
    return {"per_unit": unit, "amount": float(round(amount, 6)), "unit": equivalent["unit"]}


def _clean(text: str) -> str:
    return re.sub(r"\s{2,}", " ", text).strip()


def extract_stated_equivalent(line: str, cup_ml: Decimal = US_CUP_ML) -> tuple[str, StatedEquivalent | None]:
    """Move a bracketed metric amount out of `line`: (clean line, equivalent or None).

    Reads a bracket directly after the unit ("1/2 cup (120 ml) butter") or at the very end ("1 cup flour (120 g)"),
    and an amount after a slash ("1/2 cup / 120 ml butter").
    The bracket is removed whenever it is read; the equivalent is dropped when there is no usable quantity or an ml
    amount does not fit the unit's size. A g amount is always kept (density depends on the ingredient)."""
    text = line.strip()
    parsed = parse_ingredient(text)
    restated = find_restated_measure(text)
    if restated is not None and (restated.is_slash or parsed.status != "parsed"):
        if restated.metric_unit is None:
            return line, None
        return restated.clean, _equivalent(restated.parsed, restated.amount, restated.metric_unit, cup_ml)
    if parsed.status != "parsed" or parsed.unit not in SOURCE_UNITS or not parsed.name:
        return line, None
    name_start = len(text) - len(parsed.name) if text.endswith(parsed.name) else text.rfind(parsed.name)
    if name_start < 0:
        return line, None

    match = _BRACKET.match(text, name_start)
    if match is not None and text[match.end():].strip():
        clean = _clean(f"{text[:name_start]} {text[match.end():]}")
    else:
        match = next((m for m in _BRACKET.finditer(text, name_start + 1) if not text[m.end():].strip()), None)
        if match is None:
            return line, None
        clean = _clean(text[:match.start()])

    return clean, _equivalent(parsed, match.group("amount"), match.group("unit"), cup_ml)


def _equivalent(parsed: IngredientParse, amount: str, metric_unit: str, cup_ml: Decimal) -> StatedEquivalent | None:
    """The stated metric amount per one unit; the first number of a range stands for the whole range."""
    quantity = _source_amount(_RANGE.split(parsed.qty or "", maxsplit=1)[0])
    stated = _source_amount(_RANGE.split(amount, maxsplit=1)[0])
    if not quantity or not stated:
        return None
    unit = "ml" if metric_unit.casefold().startswith("m") else "g"
    if unit == "ml" and not _is_consistent(stated, quantity * volume_unit_ml(parsed.unit, cup_ml)):
        return None
    return {"per_unit": parsed.unit, "amount": float(round(stated / quantity, 6)), "unit": unit}


def strip_stated_bracket(line: str) -> str:
    """`line` without a bracketed metric amount the way `extract_stated_equivalent` reads one."""
    return extract_stated_equivalent(line)[0]


def line_volume_unit(line: str) -> str | None:
    parsed = parse_ingredient(line)
    return parsed.unit if parsed.status == "parsed" and parsed.unit in VOLUME_ML else None


def _core_words(line: str) -> list[str]:
    name = normalize_ingredient_name(line) or ""
    return [word for word in re.sub(r"[^\w\s]", " ", name).split() if word not in _DESCRIPTOR_WORDS]


def same_core_ingredient(before: str, after: str) -> bool:
    """True when the two lines name the same core ingredient ("butter" and "unsalted butter")."""
    words = _core_words(after)
    return bool(words) and words == _core_words(before)


def carry_equivalent(
    before_line: str, equivalent: StatedEquivalent, after_line: str, cup_ml: Decimal = US_CUP_ML,
) -> StatedEquivalent | None:
    """The equivalent of an edited line: kept (rescaled to a new volume unit) or dropped when the unit kind or
    the core ingredient changed."""
    unit = line_volume_unit(after_line)
    if unit is None or not same_core_ingredient(before_line, after_line):
        return None
    return equivalent if equivalent["per_unit"] == unit else rescale_equivalent(equivalent, unit, cup_ml)
