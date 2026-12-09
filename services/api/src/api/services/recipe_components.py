"""Serialize extracted components consistently for imports and reimports."""

from api.models import RecipeExtraction, ShoppingCategory
from api.services.allergen_keys import check_key, legacy_allergen
from api.services.ingredient_conversions import cup_ml_for_source
from api.services.stated_equivalents import extract_stated_equivalent, strip_stated_bracket
from api.services.unit_variants import build_variants


def _aligned_conversions(conversions: list[dict | None], length: int) -> list[dict | None]:
    return list(conversions) if len(conversions) == length else [None] * length


def serialize_components(
    extraction: RecipeExtraction, auto_substitute: bool, source_url: str | None = None,
) -> list[dict]:
    """Stored components. A source-stated bracket ("1 cup (120 g) flour") is moved out of the line into
    `stated_equivalents`, so `ingredients` hold clean text."""
    cup_ml = cup_ml_for_source(source_url)
    components = []
    for component in extraction.components:
        raw = [" ".join(part for part in (
            ingredient.qty, ingredient.unit.value if ingredient.unit else None, ingredient.name,
        ) if part) for ingredient in component.ingredients]
        extracted = [extract_stated_equivalent(line, cup_ml) for line in raw]
        original = [line for line, _ in extracted]
        equivalents = [equivalent for _, equivalent in extracted]
        # `apply_cup_conversions` has already built variants from the clean lines when it ran for this component.
        variants_ready = len(component.stated_equivalents) == len(original)
        variants = component.model_dump() if variants_ready or original == raw else {
            **component.model_dump(), **build_variants(original, component.steps, cup_ml=cup_ml, stated_equivalents=equivalents),
        }
        value = {
            "name": component.name or "",
            "yield_note": component.yield_note or "",
            "ingredients": original.copy(),
            "stated_equivalents": equivalents,
            "shopping_list_ingredients": [
                strip_stated_bracket(ingredient.shopping_list_value) if ingredient.shopping_list_value else display
                for ingredient, display in zip(component.ingredients, original)
            ],
            "shopping_list_categories": [ingredient.shopping_list_category or ShoppingCategory.OTHER
                                         for ingredient in component.ingredients],
            "steps": component.steps,
            "metric_ingredients": list(variants["metric_ingredients"] or original),
            "imperial_ingredients": list(variants["imperial_ingredients"] or original),
            "metric_ingredient_conversions": _aligned_conversions(variants["metric_ingredient_conversions"], len(original)),
            "imperial_ingredient_conversions": _aligned_conversions(variants["imperial_ingredient_conversions"], len(original)),
            "original_ingredient_conversions": _aligned_conversions(
                variants["original_ingredient_conversions"], len(original)),
            "metric_steps": component.metric_steps or component.steps,
            "imperial_steps": component.imperial_steps or component.steps,
            "ingredient_flags": [],
            "step_ingredient_line": component.step_ingredient_line,
            "step_ingredient_component": component.step_ingredient_component,
            "ingredient_links": component.ingredient_links,
            "linked_recipe_ids": [None] * len(component.ingredient_links),
            "ingredient_evidence": component.ingredient_evidence,
            "step_evidence": component.step_evidence,
            "name_evidence": component.name_evidence,
        }
        for index, ingredient in enumerate(component.ingredients):
            applied = bool(auto_substitute and ingredient.allergens and ingredient.substitute)
            originals = None
            original_conversions = None
            if applied:
                originals = {}
                for field in ("shopping_list_ingredients", "metric_ingredients", "imperial_ingredients"):
                    # A replacement is full ingredient text, including its own measurements.
                    originals[field] = value[field][index] if index < len(value[field]) else original[index]
                    if index >= len(value[field]):
                        value[field].extend(original[len(value[field]):])
                    value[field][index] = ingredient.substitute
                value["ingredients"][index] = ingredient.substitute
                original_conversions = {}
                for field in ("metric_ingredient_conversions", "imperial_ingredient_conversions"):
                    original_conversions[field] = value[field][index]
                    value[field][index] = None
                # A swapped-in line is plain text: no recipe-stated amount applies to it.
                value["stated_equivalents"][index] = None
                value["original_ingredient_conversions"][index] = None
            value["ingredient_flags"].append({
                "allergen": legacy_allergen(ingredient.allergens), "allergens": ingredient.allergens,
                "checked_text": check_key(original[index]) if ingredient.allergens is not None else None,
                "substitute": ingredient.substitute,
                "substitute_applied": applied,
                "original_display": original[index] if applied else None,
                "original_values": originals,
                "original_conversions": original_conversions,
            })
        components.append(value)
    return components
