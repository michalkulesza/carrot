"""Shared primitives for cup to gram/ml conversion: names, cup sizes and the lookup row shape."""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

from api.services.ingredient_parser_v2 import _APPROX, _NUM, _RANGE, IngredientParse, parse_ingredient

US_CUP_ML = Decimal("236.6")
METRIC_CUP_ML = Decimal("250")
_METRIC_CUP_TLDS = (".au", ".nz", ".ca")
NORMALIZATION_VERSION = 3
_TRAILING_MEASURE = re.compile(r"\s+\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|oz)\b.*$")
_DESCRIPTOR_PREFIXES = (
    "reduced salt", "reduced sodium", "low sodium", "store bought", "extra large",
    "large", "small", "medium", "finely", "roughly", "coarsely", "freshly", "thinly", "lightly", "firmly",
    "loosely", "fresh", "washed", "rinsed", "drained", "softened", "melted", "sifted", "chopped", "diced",
    "minced", "sliced", "grated", "shredded", "crumbled", "toasted", "uncooked", "raw", "good quality",
)


# Volume units whose amount a recipe often repeats in another unit: "3 cups (450 g)", "4 cups/32 ounces".
SOURCE_UNITS = ("cup", "tbsp", "tsp", "floz")
METRIC_UNIT = r"(?:ml|g|grams?|millilit(?:er|re)s?)"
_OTHER_UNIT = r"(?:kg|l|lit(?:er|re)s?|fl\.?\s?oz|fluid\s+ounces?|oz|ounces?|lbs?|pounds?|tbsp|tablespoons?)"
_AMOUNT = rf"{_NUM}(?:\s*{_RANGE}\s*{_NUM})?"
_LEADING_MEASURE = rf"^(?:{_APPROX.pattern[1:]})?\s*{_AMOUNT}\s*(?:fl\.?\s?oz|fluid\s+ounces?|[^\W\d_]+)\.?"
_SLASH_MEASURE = re.compile(
    rf"{_LEADING_MEASURE}(?P<restated>\s*/\s*(?P<amount>{_AMOUNT})\s*(?:(?P<metric>{METRIC_UNIT})|{_OTHER_UNIT})\b\.?"
    rf"(?:\s*/\s*{_AMOUNT}\s*(?:{METRIC_UNIT}|{_OTHER_UNIT})\b\.?)*)",
    re.I,
)
_OTHER_AMOUNT = rf"(?:{_NUM}\s*{_OTHER_UNIT}\b\.?)"
_BRACKET_SEP = r"\s*(?:/|\bor\b)\s*"
# "(120 ml)", or the metric amount with one non-metric weight/volume beside it: "(3 ounces/85 grams)", "(113g or 4oz)".
METRIC_BRACKET = (
    rf"\(\s*(?:(?:about|approx(?:imately)?\.?|around|roughly|ca\.?|~)\s*)?(?:(?P<before>{_OTHER_AMOUNT}){_BRACKET_SEP})?"
    rf"(?P<amount>{_AMOUNT})\s*(?P<metric>{METRIC_UNIT})\b\.?(?(before)|(?:{_BRACKET_SEP}{_OTHER_AMOUNT})?)\s*\)"
)
_BRACKET_AFTER_UNIT = re.compile(rf"{_LEADING_MEASURE}(?P<restated>\s*{METRIC_BRACKET})(?=\s*\S)", re.I)
_BRACKET_AT_END = re.compile(rf"(?P<restated>\s*{METRIC_BRACKET})\s*$", re.I)


@dataclass(frozen=True)
class RestatedMeasure:
    """A second amount for the same quantity, and the line without it."""

    clean: str
    parsed: IngredientParse  # of the clean line
    amount: str
    metric_unit: str | None  # as written; None for a non-metric unit such as ounces
    is_slash: bool


@dataclass(frozen=True)
class CupConversion:
    unit: Literal["ml", "g"]
    grams_per_cup: Decimal | None


def cup_ml_for_source(source_url: str | None) -> Decimal:
    host = (urlparse(source_url).hostname or "") if source_url else ""
    return METRIC_CUP_ML if host.endswith(_METRIC_CUP_TLDS) else US_CUP_ML


def find_restated_measure(line: str) -> RestatedMeasure | None:
    """The repeated amount of a volume line: "4 cups/32 ounces broth", "3 cups (450 g) flour", "2 cups puree (480 g)"."""
    for pattern in (_SLASH_MEASURE, _BRACKET_AFTER_UNIT, _BRACKET_AT_END):
        match = pattern.search(line)
        if match is None:
            continue
        clean = re.sub(r"\s{2,}", " ", f"{line[:match.start('restated')]} {line[match.end('restated'):]}").strip()
        parsed = parse_ingredient(clean)
        if parsed.status == "parsed" and parsed.unit in SOURCE_UNITS and parsed.name:
            return RestatedMeasure(clean, parsed, match.group("amount"), match.group("metric"), pattern is _SLASH_MEASURE)
    return None


def parse_measured_ingredient(line: str) -> IngredientParse:
    """`parse_ingredient`, but a repeated amount does not make the line uncertain or end up in the name.

    Separate from the parser because allergen check keys are built from its names, so those must not change."""
    restated = find_restated_measure(line)
    return restated.parsed if restated is not None else parse_ingredient(line)


def normalize_ingredient_name(line: str) -> str | None:
    """Lowercase name without quantity, unit, parentheticals, trailing notes, dots, apostrophes or hyphens."""
    parsed = parse_measured_ingredient(line)
    name = parsed.name or ""
    name = re.sub(r"\([^)]*\)", " ", name)
    name = name.split(",", 1)[0].casefold()
    name = re.sub(r"['’`]", "", name)
    name = re.sub(r"\b(\w)/(\w)\b", r"\1\2", name)
    name = name.replace(".", "")
    name = re.sub(r"[-‐–]", " ", name)
    name = re.sub(r"\s+", " ", name).strip(" ;:")
    return name or None


def _slash_names(name: str) -> list[str]:
    """Each alternative of "plain flour / all purpose flour". A word shared by both sides is written once, so it is
    given back: "beef stock/broth" is also "beef broth", and "almond/coconut milk" is "almond milk", never "almond"."""
    sides = [side.split() for side in name.split("/") if side.strip()]
    if len(sides) < 2:
        return []
    first, last = sides[0], sides[-1]
    names = []
    for index, side in enumerate(sides):
        if len(side) == 1 and index < len(sides) - 1 and len(last) > 1:
            names.append([*side, last[-1]])
            continue
        if len(side) == 1 and index > 0 and len(first) > 1:
            names.append([*first[:-1], *side])
        names.append(side)
    return [" ".join(words) for words in names]


def lookup_keys(name: str) -> list[str]:
    """The name itself and its looser fallbacks, then the same for each side of a slash."""
    keys = _descriptor_keys(name)
    for side in _slash_names(name):
        keys.extend(_descriptor_keys(side))
    return list(dict.fromkeys(keys))


def _descriptor_keys(name: str) -> list[str]:
    """The name, then without a trailing metric figure and with leading descriptors removed one at a time."""
    keys = [name]
    current = _TRAILING_MEASURE.sub("", name).strip()
    if current and current != name:
        keys.append(current)

    while True:
        prefix = next((p for p in _DESCRIPTOR_PREFIXES if current.startswith(p + " ")), None)
        if prefix is None:
            return keys
        current = current[len(prefix) + 1:].strip()
        keys.append(current)
