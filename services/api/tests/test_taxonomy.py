import pytest
from pydantic import ValidationError

from api.taxonomy import LLMTaxonomy, RecipeTaxonomy, normalize_taxonomy, time_bucket


def test_vegan_implies_vegetarian_and_dairy_free() -> None:
    result = normalize_taxonomy(RecipeTaxonomy(diet=["vegan"]))

    assert result.diet == ["vegetarian", "vegan", "dairy-free"]


def test_keto_implies_low_carb() -> None:
    assert normalize_taxonomy(RecipeTaxonomy(diet=["keto"])).diet == ["low-carb", "keto"]


def test_breakfast_dish_type_adds_breakfast_meal() -> None:
    result = normalize_taxonomy(RecipeTaxonomy(dish_type="breakfast", meal=["lunch"]))

    assert result.meal == ["breakfast", "lunch"]


def test_breakfast_meal_does_not_set_dish_type() -> None:
    assert normalize_taxonomy(RecipeTaxonomy(meal=["breakfast"])).dish_type is None


@pytest.mark.parametrize("group", ["protein", "carb"])
def test_none_is_dropped_when_another_slug_is_present(group: str) -> None:
    result = normalize_taxonomy(RecipeTaxonomy(**{group: ["none", "rice" if group == "carb" else "fish"]}))

    assert "none" not in getattr(result, group)
    assert len(getattr(result, group)) == 1


@pytest.mark.parametrize("group", ["protein", "carb"])
def test_lone_none_is_kept(group: str) -> None:
    assert getattr(normalize_taxonomy(RecipeTaxonomy(**{group: ["none"]})), group) == ["none"]


def test_lists_are_deduplicated_and_in_canonical_order() -> None:
    taxonomy = RecipeTaxonomy(cuisine=["mexican", "italian", "mexican"], diet=["keto", "vegetarian", "keto"])

    assert taxonomy.cuisine == ["italian", "mexican"]
    assert taxonomy.diet == ["vegetarian", "keto"]


@pytest.mark.parametrize("payload", [
    {"dish_type": "stew"},
    {"diet": ["paleo"]},
    {"cuisine": ["asian"]},
    {"protein": ["tofu"]},
])
def test_unknown_slugs_are_rejected(payload: dict) -> None:
    with pytest.raises(ValidationError):
        RecipeTaxonomy(**payload)


def test_normalize_is_idempotent() -> None:
    once = normalize_taxonomy(RecipeTaxonomy(dish_type="breakfast", diet=["vegan", "keto"]))

    assert normalize_taxonomy(once) == once


@pytest.mark.parametrize("minutes,expected", [
    (None, None), (0, "lte15"), (15, "lte15"), (16, "lte30"), (30, "lte30"), (31, "lte60"), (60, "lte60"), (61, "gt60"),
])
def test_time_bucket(minutes, expected) -> None:
    assert time_bucket(minutes) == expected


def _diet(slug: str, confidence: str) -> dict:
    return {"slug": slug, "confidence": confidence}


@pytest.mark.parametrize("slug", ["gluten-free", "dairy-free"])
def test_allergy_diets_need_high_confidence(slug: str) -> None:
    llm = LLMTaxonomy.model_validate({"diet": [_diet(slug, "medium"), _diet("vegetarian", "medium")]})

    assert llm.to_taxonomy().diet == ["vegetarian"]


@pytest.mark.parametrize("slug", ["gluten-free", "dairy-free"])
def test_allergy_diets_kept_at_high_confidence(slug: str) -> None:
    assert LLMTaxonomy.model_validate({"diet": [_diet(slug, "high")]}).to_taxonomy().diet == [slug]


def test_low_confidence_diets_are_dropped() -> None:
    llm = LLMTaxonomy.model_validate({"diet": [_diet("vegetarian", "low"), _diet("low-carb", "low")]})

    assert llm.to_taxonomy().diet == []


def test_unknown_llm_slugs_are_dropped_silently() -> None:
    llm = LLMTaxonomy.model_validate({
        "dish_type": "stew",
        "meal": ["dinner", "brunch"],
        "diet": [_diet("paleo", "high"), _diet("vegan", "high")],
        "cuisine": ["asian", "thai"],
        "protein": ["unicorn"],
    })

    taxonomy = llm.to_taxonomy()

    assert taxonomy.dish_type is None
    assert taxonomy.meal == ["dinner"]
    assert taxonomy.diet == ["vegetarian", "vegan", "dairy-free"]
    assert taxonomy.cuisine == ["thai"]
    assert taxonomy.protein == []


def test_llm_taxonomy_output_is_normalized() -> None:
    llm = LLMTaxonomy.model_validate({"dish_type": "breakfast", "protein": ["eggs", "none"]})

    taxonomy = llm.to_taxonomy()

    assert taxonomy.meal == ["breakfast"]
    assert taxonomy.protein == ["eggs"]
