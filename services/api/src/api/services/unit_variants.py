"""Deterministic, conservative conversion of recipe display variants."""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from api.services.ingredient_conversions import (
    US_CUP_ML, CupConversion, find_restated_measure, normalize_ingredient_name, parse_measured_ingredient,
)


_COUNT_UNITS = {
    "clove", "leaf", "pinch", "can", "slice", "sprig", "sheet", "bunch",
    "handful", "piece", "bag", "stick", "head", "package", "pkg", "jar", "bottle",
}
_SINGLE_NUMBER = re.compile(r"^\s*(\d+(?:[.,]\d+)?|\d+\s*/\s*\d+|\d+\s+\d+\s*/\s*\d+)\s*$")
_SOURCE_MEASURE = re.compile(
    r"^(?P<prefix>\s*(?:(?:about|approx(?:imately)?|around|roughly|ca\.?)\s+)?)"
    r"(?P<amount>\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+(?:[.,]\d+)?)"
    r"(?P<space>\s+)(?P<unit>fl\s?oz|fluid\s+ounces?|ounces?|oz|pounds?|lbs?|lb|funt(?:y|ow)?|pfund(?:e)?|livres?|libras?|"
    r"kilograms?|kg|kilogram(?:y|ow)?|kilogramm(?:e)?|kilogrammes?|kilogramos?|chilogramm[oi]|chil[oi]|quilogramas?|quilos?|grams?|g|gram(?:y|ow)?|gramm(?:e)?|grammes?|gramos?|grammi|gramas?|"
    r"millilit(?:er|re)s?|ml|mililitr(?:y|ow)?|mililitros?|millilitr[oi]|centilit(?:er|re)s?|cl|centylitr(?:y|ow)?|zentiliter|centilitros?|centilitr[oi]|"
    r"lit(?:er|re)s?|l|litr(?:a|y|ow|ze)?|litros?|litr[oi]|quarts?|qt|inch(?:es)?|centimeters?|centimetres?|cm)\b",
    re.I,
)
_UNICODE_FRACTIONS = {
    "½": " 1/2", "¼": " 1/4", "¾": " 3/4", "⅓": " 1/3", "⅔": " 2/3",
    "⅛": " 1/8", "⅜": " 3/8", "⅝": " 5/8", "⅞": " 7/8",
}
_FRACTION_CHARS = "".join(_UNICODE_FRACTIONS)
_CUP_MEASURE = re.compile(
    r"^(?P<prefix>\s*(?:(?:about|approx(?:imately)?|around|roughly|ca\.?)\s+)?)"
    rf"(?P<amount>\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+\s*[{_FRACTION_CHARS}]|[{_FRACTION_CHARS}]|\d+(?:[.,]\d+)?)"
    r"(?:\s*(?:-|–|—|\bto\b)\s*"
    rf"(?P<amount_max>\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+\s*[{_FRACTION_CHARS}]|[{_FRACTION_CHARS}]|\d+(?:[.,]\d+)?))?"
    r"\s*(?P<unit>[^\W\d_]+)(?:\.(?=\s))?"
    r"(?P<metric>\s*\(\s*(?:about\s+|approx\.?\s+|~\s*)?(?P<metric_amount>\d+(?:[.,]\d+)?)"
    r"(?P<metric_max>\s*[-–—]\s*\d+(?:[.,]\d+)?)?\s*"
    r"(?P<metric_unit>ml|g|grams?|millilit(?:er|re)s?)\s*\))?",
    re.I,
)
_EQUIVALENT_MEASURE = re.compile(
    r"^(?P<prefix>\s*(?:(?:about|approx(?:imately)?|around|roughly|ca\.?)\s+)?)"
    rf"(?P<amount>\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+\s*[{_FRACTION_CHARS}]|[{_FRACTION_CHARS}]|\d+(?:[.,]\d+)?)"
    r"(?:\s*(?:-|–|—|\bto\b)\s*"
    rf"(?P<amount_max>\d+\s+\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d+\s*[{_FRACTION_CHARS}]|[{_FRACTION_CHARS}]|\d+(?:[.,]\d+)?))?"
    r"\s*(?P<unit>fl\.?\s?oz|fluid\s+ounces?|[^\W\d_]+)(?:\.(?=\s))?",
    re.I,
)
# Millilitres in one of each volume unit; the cup is the recipe's own size.
VOLUME_ML = {
    "cup": None, "tbsp": Decimal("14.79"), "tsp": Decimal("4.93"), "floz": Decimal("29.57"),
    "ml": Decimal("1"), "cl": Decimal("10"), "l": Decimal("1000"),
}
_KIND_BY_SOURCE_UNIT = {
    "oz": "weight", "lb": "weight", "g": "weight", "kg": "weight",
    "ml": "volume", "cl": "volume", "l": "volume", "floz": "volume", "qt": "volume",
    "in": "length", "cm": "length",
}


def volume_unit_ml(unit: str, cup_ml: Decimal = US_CUP_ML) -> Decimal | None:
    if unit not in VOLUME_ML:
        return None
    return cup_ml if unit == "cup" else VOLUME_ML[unit]


def _number(value: str) -> Decimal | None:
    match = _SINGLE_NUMBER.match(value)
    if not match:
        return None
    token = match.group(1).replace(",", ".")
    try:
        if "/" in token:
            parts = token.split()
            fraction = parts[-1].split("/")
            result = Decimal(fraction[0]) / Decimal(fraction[1])
            return result + Decimal(parts[0]) if len(parts) == 2 else result
        return Decimal(token)
    except (InvalidOperation, ZeroDivisionError):
        return None


def _source_amount(token: str) -> Decimal | None:
    for char, ascii_fraction in _UNICODE_FRACTIONS.items():
        token = token.replace(char, ascii_fraction)
    return _number(re.sub(r"\s+", " ", token).strip())


def _amount_range(qty: str) -> tuple[Decimal, Decimal | None] | None:
    """(amount, None), or (low, high) for a rising range. "1-1/2" means one and a half, so it is neither."""
    low, *rest = (_number(part) for part in qty.split("-"))
    if low is None or len(rest) > 1 or (rest and (rest[0] is None or rest[0] <= low)):
        return None
    return low, rest[0] if rest else None


def _measure_matches(match: re.Match[str], amount: Decimal, amount_max: Decimal | None) -> bool:
    """The measure read from the text is the parsed one; guards lines with an unusual layout."""
    found_max = match.group("amount_max")
    return _source_amount(match.group("amount")) == amount and (
        _source_amount(found_max) if found_max else None
    ) == amount_max


def _round_half_up(value: Decimal, step: int) -> Decimal:
    return (value / step).to_integral_value(ROUND_HALF_UP) * step


def _round_metric(value: Decimal) -> Decimal:
    return _round_half_up(value, 1 if value < 50 else 5)


def _display(value: Decimal) -> str:
    rounded = value.quantize(Decimal("0.01" if abs(value) < 1 else "0.1"))
    return str(rounded.quantize(Decimal("1"))) if rounded == rounded.to_integral() else format(rounded.normalize(), "f")


def _display_range(low: Decimal, high: Decimal | None) -> tuple[str, str | None]:
    shown, shown_max = _display(low), _display(high) if high is not None else None
    return shown, shown_max if shown_max != shown else None


def _with_range(entry: dict[str, Any], amount_max: Decimal | None, shown_max: str | None) -> dict[str, Any]:
    """`original_qty` and `converted_qty` hold the low end; the upper ends are only present for a range."""
    if amount_max is None:
        return entry
    return {
        **entry, "original_qty_max": float(amount_max),
        "converted_qty_max": float(Decimal(shown_max)) if shown_max is not None else entry["converted_qty"],
    }


def _conversion_entry(
    original_qty: Decimal, original_unit: str, converted: str, converted_unit: str, kind: str, cup_ml: Decimal | None = None,
    source: str = "converter",
) -> dict[str, Any]:
    return {
        "original_qty": float(original_qty),
        "original_unit": original_unit,
        "converted_qty": float(Decimal(converted)),
        "converted_unit": converted_unit,
        "kind": kind,
        "cup_ml": float(cup_ml) if cup_ml is not None else None,
        "source": source,
    }


# A bracketed metric amount imported with a cup quantity goes stale when the cup
# amount is edited. +/-15% covers 236.6/240/250 ml cups and source rounding but
# still flags a one-step edit such as 1 -> 1 1/4 cups (ratio 0.81).
_STATED_TOLERANCE = Decimal("0.15")


def _is_consistent(stated: Decimal, expected: Decimal) -> bool:
    return abs(stated - expected) <= expected * _STATED_TOLERANCE


def _strip_stale_bracket(source: str, amount: Decimal, cup_ml: Decimal) -> str:
    """Imperial keeps the cup text; drop an ml bracket that no longer matches it."""
    cup_match = _CUP_MEASURE.match(source)
    if cup_match is None or not cup_match.group("metric") or _source_amount(cup_match.group("amount")) != amount:
        return source
    if not cup_match.group("metric_unit").casefold().startswith("m"):
        return source
    stated = Decimal(cup_match.group("metric_amount").replace(",", "."))
    if _is_consistent(stated, amount * cup_ml):
        return source
    return source[:cup_match.start("metric")] + source[cup_match.end():]


def _convert_cup(
    source: str,
    amount: Decimal,
    cup_conversions: Mapping[str, CupConversion] | None,
    cup_ml: Decimal,
    amount_max: Decimal | None = None,
) -> tuple[str, dict[str, Any] | None]:
    restated = find_restated_measure(source)
    text = restated.clean if restated is not None and restated.is_slash else source
    cup_match = _CUP_MEASURE.match(text)
    if cup_match is None or not _measure_matches(cup_match, amount, amount_max):
        return source, None

    # A bracket is only comparable with a single amount; a range is converted from the table.
    is_range = amount_max is not None or cup_match.group("metric_max") is not None
    stated = None if is_range else cup_match.group("metric_amount")
    shown_max = None
    conversion = None
    name = normalize_ingredient_name(source)
    if name:
        conversion = (cup_conversions or {}).get(name)
    if stated:
        unit = "ml" if cup_match.group("metric_unit").casefold().startswith("m") else "g"
        kind = "volume" if unit == "ml" else "density"
        stated_value = Decimal(stated.replace(",", "."))
        if unit == "ml":
            expected = amount * cup_ml
        elif conversion is not None and conversion.unit != "ml" and conversion.grams_per_cup is not None:
            expected = amount * conversion.grams_per_cup * cup_ml / US_CUP_ML
        else:
            expected = None  # Cannot be validated; trust the stated value.
        if expected is None or _is_consistent(stated_value, expected):
            shown = _display(stated_value)
        else:
            shown = _display(_round_metric(expected))
    else:
        if conversion is None:
            return source, None
        if conversion.unit == "ml":
            unit, kind, per_cup = "ml", "volume", cup_ml
        elif conversion.grams_per_cup is not None:
            unit, kind, per_cup = "g", "density", conversion.grams_per_cup * cup_ml / US_CUP_ML
        else:
            return source, None
        shown, shown_max = _display_range(
            _round_metric(amount * per_cup), _round_metric(amount_max * per_cup) if amount_max is not None else None,
        )
    if shown == "0":
        return source, None

    quantity = f"{shown}-{shown_max}" if shown_max is not None else shown
    line = f"{cup_match.group('prefix')}{quantity} {unit}{text[cup_match.end():]}"
    return line, _with_range(_conversion_entry(amount, "cup", shown, unit, kind, cup_ml), amount_max, shown_max)


def _convert_stated(
    source: str, amount: Decimal, unit: str, equivalent: Mapping[str, Any], cup_ml: Decimal,
    amount_max: Decimal | None = None,
) -> tuple[str, dict[str, Any]] | None:
    """Metric line from the source's own amount per unit, rescaled within volume units."""
    line_ml, stated_ml = volume_unit_ml(unit, cup_ml), volume_unit_ml(str(equivalent.get("per_unit")), cup_ml)
    measure = _EQUIVALENT_MEASURE.match(source)
    if line_ml is None or stated_ml is None or measure is None or not _measure_matches(measure, amount, amount_max):
        return None
    metric_unit = str(equivalent["unit"])
    per_unit = Decimal(str(equivalent["amount"])) * line_ml / stated_ml
    shown, shown_max = _display_range(
        _round_metric(amount * per_unit), _round_metric(amount_max * per_unit) if amount_max is not None else None,
    )
    if shown == "0":
        return None
    original_unit = "fl oz" if unit == "floz" else unit
    entry = _conversion_entry(
        amount, original_unit, shown, metric_unit, "volume" if metric_unit == "ml" else "density",
        cup_ml if unit == "cup" else None, "recipe",
    )
    quantity = f"{shown}-{shown_max}" if shown_max is not None else shown
    line = f"{measure.group('prefix')}{quantity} {metric_unit}{source[measure.end():]}"
    return line, _with_range(entry, amount_max, shown_max)


def convert_ingredient_with_metadata(
    source: str,
    target: str,
    cup_conversions: Mapping[str, CupConversion] | None = None,
    cup_ml: Decimal = US_CUP_ML,
    stated_equivalent: Mapping[str, Any] | None = None,
) -> tuple[str, dict[str, Any] | None]:
    """Convert an unambiguous parsed quantity; retain source for all other cases.

    A `stated_equivalent` (the source's own metric amount per unit) wins over the cup table for a volume line."""
    parsed = parse_measured_ingredient(source)
    if parsed.status != "parsed" or not parsed.qty or not parsed.unit or parsed.unit in _COUNT_UNITS:
        return source, None
    amounts = _amount_range(parsed.qty)
    if amounts is None:
        return source, None
    amount, amount_max = amounts
    if stated_equivalent is not None and target == "metric":
        stated = _convert_stated(source, amount, parsed.unit, stated_equivalent, cup_ml, amount_max)
        if stated is not None:
            return stated
    if parsed.unit == "cup":
        if target == "metric":
            return _convert_cup(source, amount, cup_conversions, cup_ml, amount_max)
        return (_strip_stale_bracket(source, amount, cup_ml) if amount_max is None else source), None
    if amount_max is not None:
        return source, None

    unit = parsed.unit
    measure_match = _SOURCE_MEASURE.match(source)
    if measure_match is None:
        return source, None
    # The parsed unit and original span must agree; this guards against changing
    # a number elsewhere in a line with an unusual or ambiguous layout.
    source_amount = _number(measure_match.group("amount"))
    if source_amount != amount:
        return source, None
    source_unit = measure_match.group("unit").casefold().replace(" ", "")
    aliases = {
        "ounce": "oz", "ounces": "oz", "oz": "oz", "pound": "lb", "pounds": "lb", "lb": "lb", "lbs": "lb", "funt": "lb", "funty": "lb", "funtow": "lb", "pfund": "lb", "pfunde": "lb", "livre": "lb", "livres": "lb", "libra": "lb", "libras": "lb",
        "gram": "g", "grams": "g", "gramy": "g", "gramow": "g", "gramm": "g", "gramme": "g", "grammes": "g", "gramos": "g", "grammi": "g", "gramas": "g", "g": "g", "kilogram": "kg", "kilograms": "kg", "kilogramy": "kg", "kilogramow": "kg", "kilogramm": "kg", "kilogramme": "kg", "kilogrammes": "kg", "kilogramos": "kg", "chilo": "kg", "chili": "kg", "chilogrammo": "kg", "chilogrammi": "kg", "quilo": "kg", "quilos": "kg", "quilograma": "kg", "quilogramas": "kg", "kg": "kg",
        "milliliter": "ml", "milliliters": "ml", "millilitre": "ml", "millilitres": "ml", "mililitr": "ml", "mililitrow": "ml", "mililitros": "ml", "millilitro": "ml", "millilitri": "ml", "ml": "ml",
        "centiliter": "cl", "centiliters": "cl", "centilitre": "cl", "centilitres": "cl", "centilitros": "cl", "centilitro": "cl", "centilitri": "cl", "cl": "cl",
        "liter": "l", "liters": "l", "litre": "l", "litres": "l", "litros": "l", "litro": "l", "litri": "l", "l": "l",
        "floz": "floz", "fluidounces": "floz", "quart": "qt", "quarts": "qt", "qt": "qt",
        "inch": "in", "inches": "in", "centimeter": "cm", "centimeters": "cm", "centimetre": "cm", "centimetres": "cm", "cm": "cm",
    }
    unit = aliases.get(source_unit, unit)
    if target == "metric":
        if unit in {"g", "kg", "ml", "cl", "l"}:
            return source, None
        factors = {"oz": (Decimal("28.3495"), "g"), "lb": (Decimal("453.592"), "g"), "floz": (Decimal("29.5735"), "ml"), "qt": (Decimal("946.353"), "ml"), "in": (Decimal("2.54"), "cm")}
        if unit not in factors:
            return source, None
        factor, out_unit = factors[unit]
        converted = amount * factor
        if _display(converted) == "0":
            return source, None
        if unit in {"oz", "lb"} and converted >= 1000:
            converted, out_unit = converted / 1000, "kg"
        return _converted_line(source, measure_match, amount, unit, converted, out_unit)

    if unit in {"oz", "lb"}:
        return source, None
    factors = {"g": (Decimal("0.035274"), "oz"), "kg": (Decimal("2.20462"), "lb"), "ml": (Decimal("0.033814"), "fl oz"), "cl": (Decimal("0.33814"), "fl oz"), "l": (Decimal("1.05669"), "qt"), "cm": (Decimal("0.393701"), "inch")}
    if unit not in factors:
        return source, None
    factor, out_unit = factors[unit]
    converted = amount * factor
    if _display(converted) == "0":
        return source, None
    if unit == "g" and converted >= 16:
        converted, out_unit = converted / 16, "lb"
    if unit == "ml" and converted >= 32:
        converted, out_unit = converted / 32, "qt"
    return _converted_line(source, measure_match, amount, unit, converted, out_unit)


def convert_ingredient(source: str, target: str) -> str:
    return convert_ingredient_with_metadata(source, target)[0]


def _converted_line(
    source: str, match: re.Match[str], amount: Decimal, unit: str, converted: Decimal, out_unit: str,
) -> tuple[str, dict[str, Any]]:
    shown = _display(converted)
    original_unit = "fl oz" if unit == "floz" else unit
    entry = _conversion_entry(amount, original_unit, shown, out_unit, _KIND_BY_SOURCE_UNIT[unit])
    return _replace_measure(source, match, converted, out_unit), entry


def _replace_measure(source: str, match: re.Match[str], amount: Decimal, unit: str) -> str:
    replacement = f"{match.group('prefix')}{_display(amount)} {unit}"
    suffix_start = match.end()
    source_unit = match.group("unit").casefold()
    if source_unit in {"lb", "lbs", "oz", "qt", "g", "kg", "ml", "cl", "l", "cm"}:
        if source[suffix_start:suffix_start + 1] == "." and source[suffix_start + 1:suffix_start + 2].isspace():
            suffix_start += 1
    return source[:match.start()] + replacement + source[suffix_start:]


_TEMP = re.compile(r"(?P<value>-?\d+(?:[.,]\d+)?)\s*(?P<marker>°\s*|degrees?\s+)?(?P<unit>[CF])\b", re.I)


def convert_step(source: str, target: str) -> str:
    def replace(match: re.Match[str]) -> str:
        unit = match.group("unit").upper()
        value = Decimal(match.group("value").replace(",", "."))
        if match.group("marker") is None and not (unit == "C" and value >= 30):
            return match.group(0)
        if target == "metric" and unit == "F":
            return f"{_display((value - 32) * 5 / 9)}°C"
        if target == "imperial" and unit == "C":
            return f"{_display(value * 9 / 5 + 32)}°F"
        return match.group(0)
    return _TEMP.sub(replace, source)


def build_variants(
    ingredients: list[str],
    steps: list[str],
    *,
    cup_conversions: Mapping[str, CupConversion] | None = None,
    cup_ml: Decimal = US_CUP_ML,
    stated_equivalents: Sequence[Mapping[str, Any] | None] | None = None,
) -> dict[str, list[Any]]:
    equivalents = list(stated_equivalents or [])
    metric = [
        convert_ingredient_with_metadata(
            value, "metric", cup_conversions, cup_ml, equivalents[index] if index < len(equivalents) else None,
        )
        for index, value in enumerate(ingredients)
    ]
    imperial = [convert_ingredient_with_metadata(value, "imperial", cup_conversions, cup_ml) for value in ingredients]
    return {
        "metric_ingredients": [line for line, _ in metric],
        "imperial_ingredients": [line for line, _ in imperial],
        "metric_ingredient_conversions": [entry for _, entry in metric],
        "original_ingredient_conversions": [
            entry if entry is not None and entry.get("source") == "recipe" else None for _, entry in metric
        ],
        "imperial_ingredient_conversions": [entry for _, entry in imperial],
        "metric_steps": [convert_step(value, "metric") for value in steps],
        "imperial_steps": [convert_step(value, "imperial") for value in steps],
    }
