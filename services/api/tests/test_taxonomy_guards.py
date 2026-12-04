import pytest

from api.services.taxonomy_guards import contains_dairy, contains_gluten, guard_auto_taxonomy
from api.taxonomy import RecipeTaxonomy


@pytest.mark.parametrize("ingredient", [
    "2 tbsp soy sauce", "teriyaki sauce", "200 g spaghetti", "regular pasta", "wheat flour", "1 cup flour", "panko",
    "sos sojowy", "Weizenmehl", "farine de blé", "harina", "mąka pszenna", "ramen noodles", "beer", "puff pastry",
    "hoisin sauce", "flour tortillas", "couscous", "Worcestershire sauce",
])
def test_gluten_detected(ingredient) -> None:
    assert contains_gluten([ingredient])


@pytest.mark.parametrize("ingredient", [
    "2 tbsp tamari", "rice noodles", "gluten-free flour", "gluten free soy sauce", "almond flour", "corn tortillas",
    "glass noodles", "rice", "chicken thighs", "buckwheat flour", "sin gluten pasta",
])
def test_gluten_not_detected(ingredient) -> None:
    assert not contains_gluten([ingredient])


@pytest.mark.parametrize("ingredient", [
    "parmesan", "50 g butter", "cream", "sour cream", "feta", "whole milk", "mleko", "Sahne", "yogurt", "ghee",
    "crème fraîche", "basil pesto", "halloumi", "ser żółty", "masło", "buttermilk",
])
def test_dairy_detected(ingredient) -> None:
    assert contains_dairy([ingredient])


@pytest.mark.parametrize("ingredient", [
    "coconut milk", "peanut butter", "almond milk", "oat milk", "cocoa butter", "vegan pesto", "soy yogurt",
    "coconut cream", "cream of tartar", "olive oil", "tomatoes",
])
def test_dairy_not_detected(ingredient) -> None:
    assert not contains_dairy([ingredient])


def test_guard_drops_gluten_free_even_if_model_was_confident() -> None:
    taxonomy = RecipeTaxonomy(diet=["gluten-free", "dairy-free", "high-protein"])

    result = guard_auto_taxonomy(taxonomy, ["chicken", "soy sauce", "rice"])

    assert result.diet == ["dairy-free", "high-protein"]


def test_guard_keeps_gluten_free_for_safe_ingredients() -> None:
    result = guard_auto_taxonomy(RecipeTaxonomy(diet=["gluten-free"]), ["tamari", "rice noodles", "gluten-free flour"])

    assert result.diet == ["gluten-free"]


def test_dairy_removes_dairy_free_and_vegan_but_keeps_vegetarian() -> None:
    taxonomy = RecipeTaxonomy(diet=["vegetarian", "vegan", "dairy-free"])

    result = guard_auto_taxonomy(taxonomy, ["pasta", "parmesan", "butter"])

    assert result.diet == ["vegetarian"]


def test_dairy_free_ingredients_keep_vegan_and_dairy_free() -> None:
    taxonomy = RecipeTaxonomy(diet=["vegetarian", "vegan", "dairy-free"])

    result = guard_auto_taxonomy(taxonomy, ["coconut milk", "peanut butter", "tomatoes"])

    assert result.diet == ["vegetarian", "vegan", "dairy-free"]


def test_no_ingredients_never_sets_allergy_tags() -> None:
    taxonomy = RecipeTaxonomy(diet=["vegetarian", "vegan", "dairy-free", "gluten-free", "keto"])

    result = guard_auto_taxonomy(taxonomy, [])

    assert result.diet == ["vegetarian", "low-carb", "keto"]


def test_guard_only_runs_on_auto_paths_not_user_save() -> None:
    from api.routes.recipes.common import _apply_taxonomy
    from api.models import Recipe

    recipe = Recipe(diet=[], meal=[], protein=[], carb=[], cuisine=[], method=[], components=[
        {"ingredients": ["soy sauce", "parmesan"]},
    ])

    _apply_taxonomy(recipe, RecipeTaxonomy(diet=["gluten-free", "dairy-free"]))

    assert recipe.diet == ["gluten-free", "dairy-free"]
