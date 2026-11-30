from collections.abc import Iterable

from api.constants import ALLERGENS
from api.services.ingredient_parser_v2 import parse_ingredient

EMPTY_FLAG: dict = {
    "allergen": None, "allergens": None, "checked_text": None,
    "substitute": None, "substitute_applied": False, "original_display": None,
}


def check_key(line: str) -> str:
    parsed_name = parse_ingredient(line).name
    return " ".join((parsed_name or line).casefold().split())


def ordered_allergens(values: Iterable[str]) -> list[str]:
    found = set(values)
    return [key for key in ALLERGENS if key in found]


def legacy_allergen(allergens: list[str] | None) -> str | None:
    return allergens[0] if allergens else None


def analysis_text(ingredient: str, flag: dict | None) -> str:
    if flag and flag.get("substitute_applied") and flag.get("original_display"):
        return flag["original_display"]
    return ingredient


def flag_at(component: dict, index: int) -> dict | None:
    flags = component.get("ingredient_flags") or []
    return flags[index] if index < len(flags) else None


def is_line_current(ingredient: str, flag: dict | None) -> bool:
    if not flag or flag.get("allergens") is None:
        return False
    return flag.get("checked_text") == check_key(analysis_text(ingredient, flag))


def stale_lines(components: list[dict]) -> list[tuple[int, int, str, str]]:
    """(component, line, text to analyse, check key) for every line without a current full check."""
    stale = []
    for component_index, component in enumerate(components):
        for line_index, ingredient in enumerate(component.get("ingredients") or []):
            flag = flag_at(component, line_index)
            if not is_line_current(ingredient, flag):
                text = analysis_text(ingredient, flag)
                stale.append((component_index, line_index, text, check_key(text)))
    return stale


def components_fully_checked(components: list[dict]) -> bool:
    return not stale_lines(components)


def rekeyed_components(components: list[dict]) -> list[dict]:
    """Components whose checked flags are re-keyed to the stored text, which sanitising may have normalised."""
    rekeyed = []
    for component in components:
        flags = [
            {**flag, "checked_text": check_key(analysis_text(ingredient, flag))}
            if flag and flag.get("allergens") is not None else flag
            for ingredient, flag in zip(component.get("ingredients") or [], component.get("ingredient_flags") or [])
        ]
        rekeyed.append({**component, "ingredient_flags": flags + (component.get("ingredient_flags") or [])[len(flags):]})
    return rekeyed


def checked_flag(previous: dict | None, allergens: list[str], key: str) -> dict:
    return {
        **EMPTY_FLAG,
        **(previous or {}),
        "allergens": allergens,
        "allergen": legacy_allergen(allergens),
        "checked_text": key,
    }


def viewer_components(components: list, viewer_allergens: Iterable[str]) -> list:
    """Components whose legacy `allergen` is the first stored allergen the viewer avoids."""
    avoided = set(viewer_allergens)
    result = []
    for component in components:
        flags = component.get("ingredient_flags") if isinstance(component, dict) else None
        if not flags:
            result.append(component)
            continue
        result.append({**component, "ingredient_flags": [_viewer_flag(flag, avoided) for flag in flags]})
    return result


def _viewer_flag(flag: dict | None, avoided: set[str]) -> dict | None:
    if not flag or flag.get("allergens") is None:
        return flag
    return {**flag, "allergen": next((key for key in flag["allergens"] if key in avoided), None)}
