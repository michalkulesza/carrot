"""Shared primitives for cup to gram/ml conversion: names, cup sizes and the lookup row shape."""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

from api.services.ingredient_parser_v2 import parse_ingredient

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


@dataclass(frozen=True)
class CupConversion:
    unit: Literal["ml", "g"]
    grams_per_cup: Decimal | None


def cup_ml_for_source(source_url: str | None) -> Decimal:
    host = (urlparse(source_url).hostname or "") if source_url else ""
    return METRIC_CUP_ML if host.endswith(_METRIC_CUP_TLDS) else US_CUP_ML


def normalize_ingredient_name(line: str) -> str | None:
    """Lowercase name without quantity, unit, parentheticals, trailing notes, dots, apostrophes or hyphens."""
    parsed = parse_ingredient(line)
    name = parsed.name or ""
    name = re.sub(r"\([^)]*\)", " ", name)
    name = name.split(",", 1)[0].casefold()
    name = re.sub(r"['’`]", "", name)
    name = re.sub(r"\b(\w)/(\w)\b", r"\1\2", name)
    name = name.replace(".", "")
    name = re.sub(r"[-‐–]", " ", name)
    name = re.sub(r"\s+", " ", name).strip(" ;:")
    return name or None


def lookup_keys(name: str) -> list[str]:
    """The name itself, then looser fallbacks: a trailing metric figure and leading descriptors removed one at a time."""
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
