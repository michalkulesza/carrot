from decimal import Decimal
from unittest.mock import AsyncMock

import pytest

from api.models import ImportMetadata, ImportResult, RecipeExtraction, SaveComponent
from api.routes.recipes.update import _reconcile_component_derivatives
from api.services import cup_variants, import_worker
from api.services.ingredient_conversions import CupConversion
from api.services.recipe_components import serialize_components
from api.services.unit_variants import build_variants, convert_ingredient_with_metadata

CONVERSIONS = {
    "milk": CupConversion("ml", None),
    "all purpose flour": CupConversion("g", Decimal("125")),
    "butter": CupConversion("g", Decimal("227")),
    "sugar": CupConversion("g", Decimal("200")),
}
AU = Decimal("250")


def metric(line, cup_ml=Decimal("236.6"), conversions=CONVERSIONS):
    return convert_ingredient_with_metadata(line, "metric", conversions, cup_ml)


def test_milk_converts_to_ml_with_volume_entry():
    line, entry = metric("1 cup milk")
    assert line == "235 ml milk"
    assert entry == {
        "original_qty": 1.0, "original_unit": "cup", "converted_qty": 235.0,
        "converted_unit": "ml", "kind": "volume", "cup_ml": 236.6, "source": "converter",
    }


def test_flour_converts_to_grams_with_density_entry_and_keeps_the_rest_of_the_line():
    line, entry = metric("1 cup all-purpose flour, sifted")
    assert line == "125 g all-purpose flour, sifted"
    assert entry["kind"] == "density"
    assert entry["original_qty"] == 1.0 and entry["original_unit"] == "cup"


def test_half_cup_butter_is_115_g_from_a_unicode_fraction():
    line, entry = metric("½ cup butter")
    assert line == "115 g butter"
    assert entry["kind"] == "density" and entry["original_qty"] == 0.5


def test_tablespoons_never_convert():
    assert metric("2 tbsp sugar") == ("2 tbsp sugar", None)


@pytest.mark.parametrize("line,expected", [
    ("1 1/2 cups butter", "340 g butter"),
    ("1½ cups butter", "340 g butter"),
    ("1 ½ cups butter", "340 g butter"),
    ("1.5 cups butter", "340 g butter"),
])
def test_fractions_and_mixed_numbers(line, expected):
    result, entry = metric(line)
    assert result == expected
    assert entry["original_qty"] == 1.5


@pytest.mark.parametrize("grams_per_cup,qty,expected", [
    ("100", "1/4", "25 g"),
    ("200", "1/4", "50 g"),
    ("202", "1/4", "50 g"),
    ("198", "1/4", "50 g"),
    ("196", "1/4", "49 g"),
    ("210", "1/4", "55 g"),
    ("211", "1/4", "55 g"),
    ("208", "1/4", "50 g"),
])
def test_gram_rounding_boundaries(grams_per_cup, qty, expected):
    conversions = {"rice": CupConversion("g", Decimal(grams_per_cup))}
    line, _ = metric(f"{qty} cup rice", conversions=conversions)
    assert line == f"{expected} rice"


@pytest.mark.parametrize("qty,expected", [
    ("1/4", "60 ml"),
    ("1/8", "30 ml"),
    ("1/2", "120 ml"),
    ("3/4", "175 ml"),
])
def test_ml_rounding_boundaries(qty, expected):
    assert metric(f"{qty} cup milk")[0] == f"{expected} milk"


def test_ml_rounding_steps_at_50():
    conversions = {"milk": CupConversion("ml", None)}
    assert metric("1/5 cup milk", cup_ml=Decimal("250"), conversions=conversions)[0] == "50 ml milk"
    assert metric("0.21 cup milk", cup_ml=Decimal("250"), conversions=conversions)[0] == "55 ml milk"
    assert metric("0.19 cup milk", cup_ml=Decimal("250"), conversions=conversions)[0] == "48 ml milk"
    assert metric("0.4 cup milk", cup_ml=Decimal("250"), conversions=conversions)[0] == "100 ml milk"
    assert metric("0.5 cup milk", cup_ml=Decimal("250"), conversions=conversions)[0] == "125 ml milk"
    assert metric("1 cup milk", conversions=conversions)[0] == "235 ml milk"


@pytest.mark.parametrize("host", ["https://www.taste.com.au/r", "https://x.co.nz/r", "https://x.ca/r"])
def test_regional_cup_is_250_ml(host):
    from api.services.ingredient_conversions import cup_ml_for_source

    cup_ml = cup_ml_for_source(host)
    assert cup_ml == AU
    line, entry = metric("1 cup milk", cup_ml=cup_ml)
    assert line == "250 ml milk" and entry["cup_ml"] == 250.0
    flour, flour_entry = metric("1 cup all-purpose flour", cup_ml=cup_ml)
    assert flour == "130 g all-purpose flour" and flour_entry["cup_ml"] == 250.0


def test_stated_metric_equivalent_is_used_without_a_table_lookup():
    line, entry = metric("1 cup (240 ml) whole milk", conversions={})
    assert line == "240 ml whole milk"
    assert (entry["original_qty"], entry["original_unit"], entry["converted_qty"], entry["kind"]) == (1.0, "cup", 240.0, "volume")

    line, entry = metric("1 cup (125 g) flour", conversions=None)
    assert line == "125 g flour" and entry["kind"] == "density" and entry["converted_unit"] == "g"


def test_consistent_stated_ml_is_kept_and_bracket_dropped():
    line, entry = metric("1/4 cup (60ml) mirin", conversions={})
    assert line == "60 ml mirin"
    assert (entry["converted_qty"], entry["converted_unit"], entry["kind"]) == (60.0, "ml", "volume")
    assert metric("1 cup (250 ml) milk", conversions={})[0] == "250 ml milk"
    assert metric("1 cup (240 ml) milk", cup_ml=AU, conversions={})[0] == "240 ml milk"


@pytest.mark.parametrize("line,cup_ml,expected,qty", [
    ("1/3 cup (60ml) mirin", Decimal("236.6"), "80 ml mirin", 80.0),
    ("1/20 cup (60ml) mirin", Decimal("236.6"), "12 ml mirin", 12.0),
    ("1 cup (60ml) mirin", AU, "250 ml mirin", 250.0),
    ("1 1/4 cups (240 ml) mirin", Decimal("236.6"), "295 ml mirin", 295.0),
])
def test_stale_stated_ml_is_recomputed_from_cups(line, cup_ml, expected, qty):
    result, entry = metric(line, cup_ml=cup_ml, conversions={})
    assert result == expected
    assert (entry["converted_qty"], entry["converted_unit"], entry["kind"]) == (qty, "ml", "volume")


def test_stated_grams_validated_only_with_a_density():
    assert metric("1 cup (200 g) sugar")[0] == "200 g sugar"
    assert metric("1 cup (190 g) sugar")[0] == "190 g sugar"
    line, entry = metric("1 cup (125 g) sugar")
    assert line == "200 g sugar" and entry["kind"] == "density" and entry["converted_unit"] == "g"
    assert metric("2 cups (125 g) sugar")[0] == "400 g sugar"
    assert metric("2 cups (125 g) quinoa")[0] == "125 g quinoa"
    assert metric("2 cups (125 g) milk")[0] == "125 g milk"


def test_converted_line_keeps_prefix_and_suffix_and_drops_bracket():
    assert metric("about 1/3 cup (60 ml) mirin, divided", conversions={})[0] == "about 80 ml mirin, divided"


def test_imperial_drops_only_a_stale_ml_bracket():
    imperial = lambda line: convert_ingredient_with_metadata(line, "imperial", CONVERSIONS)
    assert imperial("1/3 cup (60ml) mirin") == ("1/3 cup mirin", None)
    assert imperial("1/4 cup (60ml) mirin") == ("1/4 cup (60ml) mirin", None)
    assert imperial("1/3 cup (60 g) mirin") == ("1/3 cup (60 g) mirin", None)


def test_unknown_ingredient_and_ranges_stay_as_written():
    assert metric("1 cup quinoa") == ("1 cup quinoa", None)
    assert metric("1-2 cups milk") == ("1-2 cups milk", None)


def test_imperial_keeps_cup_lines_unchanged():
    assert convert_ingredient_with_metadata("1 cup milk", "imperial", CONVERSIONS) == ("1 cup milk", None)


def test_a_cup_elsewhere_in_the_line_no_longer_blocks_other_conversions():
    line, entry = convert_ingredient_with_metadata("200 g flour (about 1 1/2 cups)", "imperial", CONVERSIONS)
    assert line == "7.1 oz flour (about 1 1/2 cups)" and entry["kind"] == "weight"


def test_existing_conversions_carry_metadata_matching_the_line():
    line, entry = convert_ingredient_with_metadata("8 oz butter", "metric")
    assert line == "226.8 g butter"
    assert entry == {
        "original_qty": 8.0, "original_unit": "oz", "converted_qty": 226.8,
        "converted_unit": "g", "kind": "weight", "cup_ml": None, "source": "converter",
    }

    line, entry = convert_ingredient_with_metadata("100 g sugar", "imperial")
    assert line.startswith("3.5 oz") and (entry["converted_qty"], entry["converted_unit"], entry["kind"]) == (3.5, "oz", "weight")

    line, entry = convert_ingredient_with_metadata("250 ml milk", "imperial")
    assert line == "8.5 fl oz milk"
    assert (entry["original_unit"], entry["converted_unit"], entry["kind"]) == ("ml", "fl oz", "volume")

    line, entry = convert_ingredient_with_metadata("10 cm piece ginger", "imperial")
    assert entry["kind"] == "length" and entry["converted_unit"] == "inch"
    assert line.startswith(f"{entry['converted_qty']} inch")

    assert convert_ingredient_with_metadata("1 oz butter", "imperial")[1] is None
    assert convert_ingredient_with_metadata("5 g salt", "metric")[1] is None


def test_build_variants_aligns_metadata_with_ingredients():
    ingredients = ["1 cup milk", "2 tbsp sugar", "8 oz butter", "1 egg"]
    result = build_variants(ingredients, ["Bake at 400°F."], cup_conversions=CONVERSIONS)
    assert result["metric_ingredients"] == ["235 ml milk", "2 tbsp sugar", "226.8 g butter", "1 egg"]
    assert [bool(entry) for entry in result["metric_ingredient_conversions"]] == [True, False, True, False]
    assert result["imperial_ingredients"] == ingredients
    assert result["imperial_ingredient_conversions"] == [None] * 4
    assert result["metric_steps"] == ["Bake at 204.4°C."]
    for key in ("metric_ingredient_conversions", "imperial_ingredient_conversions"):
        assert len(result[key]) == len(ingredients)


def extraction(*lines, steps=("Mix.",)):
    ingredients = []
    for qty, unit, name in lines:
        ingredients.append({"qty": qty, "unit": unit, "name": name})
    return RecipeExtraction.model_validate({
        "title": "T", "components": [{"ingredients": ingredients, "steps": list(steps)}],
    })


@pytest.mark.asyncio
async def test_apply_cup_conversions_rebuilds_metric_variants(monkeypatch):
    resolver = AsyncMock(return_value=CONVERSIONS)
    monkeypatch.setattr(cup_variants, "resolve_cup_conversions", resolver)
    recipe = extraction(("1", "cup", "milk"), ("2", "tbsp", "sugar"))

    await cup_variants.apply_cup_conversions(recipe, "https://x.com.au/r")

    component = recipe.components[0]
    assert component.metric_ingredients == ["250 ml milk", "2 tbsp sugar"]
    assert component.metric_ingredient_conversions[0]["cup_ml"] == 250.0
    assert component.metric_ingredient_conversions[1] is None
    assert component.imperial_ingredient_conversions == [None, None]
    resolver.assert_awaited_once()
    assert resolver.await_args.args[0] == ["1 cup milk"]
    assert resolver.await_args.kwargs == {"allow_llm": True}


@pytest.mark.asyncio
async def test_apply_cup_conversions_skips_the_resolver_without_cup_lines(monkeypatch):
    resolver = AsyncMock()
    monkeypatch.setattr(cup_variants, "resolve_cup_conversions", resolver)
    recipe = extraction(("2", "tbsp", "sugar"))

    await cup_variants.apply_cup_conversions(recipe, None)

    resolver.assert_not_awaited()


@pytest.mark.asyncio
async def test_apply_cup_conversions_never_fails_the_import(monkeypatch):
    monkeypatch.setattr(cup_variants, "resolve_cup_conversions", AsyncMock(side_effect=RuntimeError("boom")))
    recipe = extraction(("1", "cup", "milk"))
    recipe.components[0].metric_ingredients = ["kept"]

    await cup_variants.apply_cup_conversions(recipe, None)

    assert recipe.components[0].metric_ingredients == ["kept"]


@pytest.mark.asyncio
async def test_save_recipe_stores_conversion_metadata(monkeypatch):
    from types import SimpleNamespace
    from unittest.mock import Mock
    from uuid import uuid4

    monkeypatch.setattr(cup_variants, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))
    session = SimpleNamespace(get=AsyncMock(return_value=None), add=Mock(), flush=AsyncMock())
    monkeypatch.setattr(import_worker, "settle_allergen_status", AsyncMock())
    for name in ("_archive_thumbnail", "_link_recipe_to_household", "queue_recipe_embedding"):
        monkeypatch.setattr(import_worker, name, AsyncMock())

    recipe = await import_worker._save_recipe(
        session, SimpleNamespace(user_id=uuid4(), household_id=None),
        ImportResult(stage="transcript", recipe=extraction(("1", "cup", "milk")), metadata=ImportMetadata()),
    )

    component = recipe.components[0]
    assert component["metric_ingredients"] == ["235 ml milk"]
    assert component["metric_ingredient_conversions"][0]["converted_unit"] == "ml"
    assert component["imperial_ingredient_conversions"] == [None]


def test_serialize_components_copies_metadata_and_clears_it_for_substitutes():
    source = RecipeExtraction.model_validate({
        "title": "T",
        "components": [{
            "ingredients": [
                {"qty": "1", "unit": "cup", "name": "milk", "allergens": ["milk"], "substitute": "1 cup oat milk"},
                {"qty": "8", "unit": "oz", "name": "butter"},
            ],
            "steps": [],
            **build_variants(["1 cup milk", "8 oz butter"], [], cup_conversions=CONVERSIONS),
        }],
    })

    kept = serialize_components(source, False)[0]
    assert [bool(entry) for entry in kept["metric_ingredient_conversions"]] == [True, True]

    replaced = serialize_components(source, True)[0]
    assert replaced["metric_ingredients"][0] == "1 cup oat milk"
    assert replaced["metric_ingredient_conversions"][0] is None
    assert replaced["metric_ingredient_conversions"][1]["kind"] == "weight"
    assert replaced["ingredient_flags"][0]["original_values"]["metric_ingredients"] == "235 ml milk"
    parked = replaced["ingredient_flags"][0]["original_conversions"]
    assert parked["metric_ingredient_conversions"] == kept["metric_ingredient_conversions"][0]
    assert parked["imperial_ingredient_conversions"] is None
    assert kept["ingredient_flags"][0]["original_conversions"] is None


def test_serialize_components_falls_back_to_unconverted_metadata():
    source = extraction(("1", None, "egg"), ("2", None, "onion"))
    component = serialize_components(source, False)[0]
    assert component["metric_ingredient_conversions"] == [None, None]
    assert component["imperial_ingredient_conversions"] == [None, None]


def save_component(ingredients, **extra):
    return SaveComponent(name="", yield_note="", ingredients=ingredients, steps=[], **extra)


def test_save_keeps_stored_metadata_for_unchanged_lines_and_reconverts_edited_ones():
    entry = {"original_qty": 1.0, "original_unit": "cup", "converted_qty": 235.0,
             "converted_unit": "ml", "kind": "volume", "cup_ml": 236.6}
    stored = [{
        "ingredients": ["1 cup milk"], "steps": [],
        "metric_ingredients": ["235 ml milk"], "imperial_ingredients": ["1 cup milk"],
        "metric_ingredient_conversions": [entry], "imperial_ingredient_conversions": [None],
    }]

    unchanged = _reconcile_component_derivatives(stored, [save_component(["1 cup milk"])])[0]
    assert unchanged.metric_ingredient_conversions == [entry]
    assert unchanged.imperial_ingredient_conversions == [None]

    incoming = _reconcile_component_derivatives(
        stored, [save_component(["1 cup milk"], metric_ingredient_conversions=[{**entry, "converted_qty": 1.0}])],
    )[0]
    assert incoming.metric_ingredient_conversions == [entry]

    edited = _reconcile_component_derivatives(
        stored, [save_component(["2 cups milk"])], cup_conversions=CONVERSIONS, cup_ml=Decimal("236.6"),
    )[0]
    assert edited.metric_ingredients == ["475 ml milk"]
    assert edited.metric_ingredient_conversions[0]["original_qty"] == 2.0
    assert edited.imperial_ingredient_conversions == [None]


def test_save_keeps_client_variants_and_metadata_for_a_substitution_toggle():
    entry = {"original_qty": 1.0, "original_unit": "cup", "converted_qty": 235.0,
             "converted_unit": "ml", "kind": "volume", "cup_ml": 236.6}
    unflagged = {"allergen": "milk", "substitute": "1 cup oat milk", "substitute_applied": False, "original_display": None}
    stored = [{
        "ingredients": ["1 cup milk", "1 cup flour"], "steps": [],
        "metric_ingredients": ["235 ml milk", "125 g flour"], "imperial_ingredients": ["1 cup milk", "1 cup flour"],
        "metric_ingredient_conversions": [entry, entry], "imperial_ingredient_conversions": [None, None],
        "ingredient_flags": [unflagged, {"allergen": None, "substitute": None, "substitute_applied": False, "original_display": None}],
    }]
    applied_flag = {**unflagged, "substitute_applied": True, "original_display": "1 cup milk",
                    "original_conversions": {"metric_ingredient_conversions": entry, "imperial_ingredient_conversions": None}}

    swapped = _reconcile_component_derivatives(stored, [save_component(
        ["1 cup oat milk", "1 cup flour"],
        metric_ingredients=["1 cup oat milk", "125 g flour"], imperial_ingredients=["1 cup oat milk", "1 cup flour"],
        metric_ingredient_conversions=[None, entry], imperial_ingredient_conversions=[None, None],
        ingredient_flags=[applied_flag, stored[0]["ingredient_flags"][1]],
    )])[0]
    assert swapped.metric_ingredients == ["1 cup oat milk", "125 g flour"]
    assert swapped.metric_ingredient_conversions == [None, entry]
    assert swapped.ingredient_flags[0].original_conversions["metric_ingredient_conversions"] == entry

    edited_without_toggle = _reconcile_component_derivatives(stored, [save_component(
        ["2 cups milk", "1 cup flour"], ingredient_flags=stored[0]["ingredient_flags"],
    )], cup_conversions=CONVERSIONS)[0]
    assert edited_without_toggle.metric_ingredient_conversions[0]["original_qty"] == 2.0
    assert edited_without_toggle.metric_ingredient_conversions[1] == entry


def test_name_normalisation_folds_punctuation_variants():
    from api.services.ingredient_conversions import normalize_ingredient_name

    assert {normalize_ingredient_name(line) for line in ("1 cup AP flour", "1 cup a.p. flour", "1 cup A/P flour")} == {"ap flour"}
    assert normalize_ingredient_name("1 cup All-Purpose Flour") == normalize_ingredient_name("1 cup all purpose flour")
    assert normalize_ingredient_name("1 cup confectioners' sugar") == "confectioners sugar"
    assert normalize_ingredient_name("1 szklanka mąki pszennej") == "mąki pszennej"


def test_lookup_keys_strip_trailing_metric_and_leading_descriptors():
    from api.services.ingredient_conversions import lookup_keys

    assert lookup_keys("large chocolate chips") == ["large chocolate chips", "chocolate chips"]
    assert lookup_keys("plain yogurt 110 g") == ["plain yogurt 110 g", "plain yogurt"]
    assert lookup_keys("finely grated parmesan cheese")[1:] == ["grated parmesan cheese", "parmesan cheese"]
    assert lookup_keys("cooked rice") == ["cooked rice"]
