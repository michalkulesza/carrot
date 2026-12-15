import asyncio
from contextlib import asynccontextmanager
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api.models import AllergenFlag, RecipeExtraction, SaveComponent, StatedEquivalent
from api.routes.recipes.unit_preview import UnitPreviewRequest, unit_preview
from api.routes.recipes.update import _reconcile_component_derivatives
from api.services import cup_variants, data_migrations, stated_equivalent_backfill, variant_rebuild
from api.services.ingredient_conversions import CupConversion
from api.services.recipe_components import serialize_components
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.stated_equivalents import (
    carry_equivalent, extract_stated_equivalent, rescale_equivalent, same_core_ingredient, valid_equivalent,
)
from api.services.unit_variants import build_variants, convert_ingredient_with_metadata

CUP_ML = Decimal("236.6")
AU_CUP_ML = Decimal("250")
CONVERSIONS = {"butter": CupConversion("g", Decimal("227")), "milk": CupConversion("ml", None)}


def eq(per_unit="cup", amount=240.0, unit="ml"):
    return {"per_unit": per_unit, "amount": amount, "unit": unit}


# ── Extraction ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("line, clean, expected", [
    ("1/2 cup (120ml) butter", "1/2 cup butter", eq(amount=240.0)),
    ("1/2 cup (120 ml) butter", "1/2 cup butter", eq(amount=240.0)),
    ("1 cup (about 120 g) flour", "1 cup flour", eq(amount=120.0, unit="g")),
    ("1 cup (approx. 120 g) flour", "1 cup flour", eq(amount=120.0, unit="g")),
    ("1 cup flour (120g)", "1 cup flour", eq(amount=120.0, unit="g")),
    ("1 cup flour (120 grams)", "1 cup flour", eq(amount=120.0, unit="g")),
    ("½ cup (60 g) butter", "½ cup butter", eq(amount=120.0, unit="g")),
    ("1 1/2 cups (360 ml) milk", "1 1/2 cups milk", eq(amount=240.0)),
    ("1 tbsp (15 ml) oil", "1 tbsp oil", eq("tbsp", 15.0)),
    ("2 fl oz (60 ml) milk", "2 fl oz milk", eq("floz", 30.0)),
    ("1 szklanka (240 ml) mleka", "1 szklanka mleka", eq(amount=240.0)),
    ("1 cup (120 g) flour, sifted", "1 cup flour, sifted", eq(amount=120.0, unit="g")),
])
def test_extracts_bracket_forms(line, clean, expected):
    assert extract_stated_equivalent(line, CUP_ML) == (clean, expected)


def test_range_uses_the_first_number():
    assert extract_stated_equivalent("1-2 cups (240-480 ml) milk", CUP_ML) == (
        "1-2 cups milk", eq(amount=240.0),
    )


def test_a_line_without_a_quantity_loses_the_bracket_but_has_no_equivalent():
    assert extract_stated_equivalent("cup flour (120 g)", CUP_ML)[1] is None
    clean, equivalent = extract_stated_equivalent("a cup (120 g) flour", CUP_ML)
    assert equivalent is None


def test_an_ml_bracket_that_fits_no_cup_size_is_removed_but_ignored():
    assert extract_stated_equivalent("1 cup (100 ml) milk", CUP_ML) == ("1 cup milk", None)
    assert extract_stated_equivalent("1/2 cup (60 ml) butter", CUP_ML) == ("1/2 cup butter", None)


def test_a_cup_size_ml_bracket_is_trusted_for_either_cup_size():
    assert extract_stated_equivalent("1 cup (250 ml) milk", CUP_ML)[1] == eq(amount=250.0)
    assert extract_stated_equivalent("1 cup (250 ml) milk", AU_CUP_ML)[1] == eq(amount=250.0)


def test_a_g_bracket_on_a_volume_unit_is_always_kept():
    assert extract_stated_equivalent("1 cup (5 g) flour", CUP_ML)[1] == eq(amount=5.0, unit="g")
    assert extract_stated_equivalent("1 cup (900 g) flour", CUP_ML)[1] == eq(amount=900.0, unit="g")


@pytest.mark.parametrize("line", [
    "1 cup flour", "2 eggs (100g)", "1 (14 oz) can tomatoes", "1 cup butter (225 g), softened", "1 cup (120 g)",
    "8 oz (225 g) chocolate", "salt to taste", "",
])
def test_lines_without_a_readable_bracket_are_untouched(line):
    assert extract_stated_equivalent(line, CUP_ML) == (line, None)


def test_extraction_is_idempotent():
    clean, _ = extract_stated_equivalent("1 cup (120 g) flour", CUP_ML)
    assert extract_stated_equivalent(clean, CUP_ML) == (clean, None)


def test_valid_equivalent_checks_shape_and_unit():
    assert valid_equivalent({"per_unit": "cup", "amount": 5, "unit": "g"}) == eq(amount=5.0, unit="g")
    assert valid_equivalent(StatedEquivalent(per_unit="tbsp", amount=15, unit="ml")) == eq("tbsp", 15.0)
    for bad in (None, {}, {"per_unit": "can", "amount": 5, "unit": "g"}, {"per_unit": "cup", "amount": 0, "unit": "g"},
                {"per_unit": "cup", "amount": float("nan"), "unit": "g"}, {"per_unit": "cup", "amount": 5, "unit": "oz"},
                {"per_unit": "cup", "amount": "5", "unit": "g"}, "cup"):
        assert valid_equivalent(bad) is None


def test_rescale_goes_through_ml():
    assert rescale_equivalent(eq(amount=120.0), "tbsp", CUP_ML)["amount"] == pytest.approx(7.5, abs=0.01)
    assert rescale_equivalent(eq(amount=120.0), "tbsp", CUP_ML)["per_unit"] == "tbsp"
    assert rescale_equivalent(eq("tbsp", 7.5), "cup", CUP_ML)["amount"] == pytest.approx(120.0, abs=0.05)
    assert rescale_equivalent(eq(), "g") is None


def test_edit_rules_name_and_unit():
    butter = eq(amount=240.0)
    assert carry_equivalent("1 cup butter", butter, "3 cups butter") == butter
    assert carry_equivalent("1 cup butter", butter, "1 cup unsalted butter") == butter
    assert carry_equivalent("1 cup butter", butter, "1 cup olive oil") is None
    assert carry_equivalent("1 cup butter", butter, "100 g butter") is None
    assert carry_equivalent("1 cup butter", butter, "2 butter") is None
    assert same_core_ingredient("butter", "melted butter") and not same_core_ingredient("butter", "oil")


# ── Converter ─────────────────────────────────────────────────────────────────

def metric(line, equivalent=None, cup_ml=CUP_ML, conversions=CONVERSIONS):
    return convert_ingredient_with_metadata(line, "metric", conversions, cup_ml, equivalent)


def test_equivalent_beats_the_cup_table_and_marks_its_source():
    line, entry = metric("1/2 cup butter", eq(amount=240.0, unit="ml"))
    assert line == "120 ml butter"
    assert entry == {
        "original_qty": 0.5, "original_unit": "cup", "converted_qty": 120.0,
        "converted_unit": "ml", "kind": "volume", "cup_ml": 236.6, "source": "recipe",
    }
    table_line, table_entry = metric("1/2 cup butter")
    assert table_line == "115 g butter" and table_entry["source"] == "converter"


def test_g_equivalent_is_a_density_entry():
    line, entry = metric("2 cups flour", eq(amount=120.0, unit="g"))
    assert line == "240 g flour" and entry["kind"] == "density" and entry["source"] == "recipe"


def test_amount_edit_follows_the_ratio():
    assert metric("3/4 cup butter", eq(amount=240.0))[0] == "180 ml butter"
    assert metric("1/2 cup butter", eq(amount=240.0))[0] == "120 ml butter"


def test_equivalent_rescales_cup_to_tbsp():
    line, entry = metric("2 tbsp butter", eq(amount=120.0, unit="g"))
    assert line == "15 g butter" and entry["original_unit"] == "tbsp" and entry["cup_ml"] is None


def test_equivalent_rescales_with_a_250_ml_source_cup():
    line, _ = metric("1 tbsp butter", eq(amount=250.0), cup_ml=AU_CUP_ML)
    assert line == "15 ml butter"  # 250 ml/cup * 14.79 / 250
    assert metric("1 cup butter", eq(amount=250.0), cup_ml=AU_CUP_ML)[0] == "250 ml butter"


def test_an_equivalent_that_does_not_apply_falls_back():
    assert metric("100 g butter", eq(amount=240.0)) == ("100 g butter", None)
    assert metric("1 cup butter", eq("can", 240.0))[1]["source"] == "converter"
    assert convert_ingredient_with_metadata("1 cup butter", "imperial", None, CUP_ML, eq()) == ("1 cup butter", None)


def test_build_variants_threads_equivalents_and_builds_original_conversions():
    result = build_variants(
        ["1/2 cup butter", "1 cup milk", "2 eggs"], [], cup_conversions=CONVERSIONS, cup_ml=CUP_ML,
        stated_equivalents=[eq(amount=240.0), None, None],
    )
    assert result["metric_ingredients"] == ["120 ml butter", "235 ml milk", "2 eggs"]
    assert [entry and entry["source"] for entry in result["metric_ingredient_conversions"]] == ["recipe", "converter", None]
    assert result["imperial_ingredients"] == ["1/2 cup butter", "1 cup milk", "2 eggs"]
    assert result["original_ingredient_conversions"] == [result["metric_ingredient_conversions"][0], None, None]


def test_convert_line_is_never_a_cup_miss_with_an_equivalent():
    converted = variant_rebuild.convert_line("1 cup quinoa flour", {}, CUP_ML, eq(amount=120.0, unit="g"))
    assert converted.cup_miss is None and converted.metric_line == "120 g quinoa flour"
    assert converted.original_conversion == converted.metric_conversion
    assert variant_rebuild.convert_line("1 cup quinoa flour", {}, CUP_ML).cup_miss == "quinoa flour"


# ── Import ────────────────────────────────────────────────────────────────────

def extraction(*lines):
    ingredients = [{"qty": qty, "unit": unit, "name": name} for qty, unit, name in lines]
    return RecipeExtraction.model_validate({"title": "T", "components": [{"ingredients": ingredients, "steps": ["Mix."]}]})


@pytest.mark.asyncio
async def test_import_cleans_labels_and_fills_the_aligned_array(monkeypatch):
    monkeypatch.setattr(cup_variants, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))
    recipe = extraction(("1/2", "cup", "(120 ml) butter"), ("1", "cup", "flour (120g)"), ("2", None, "eggs"), ("1", "cup", "milk"))

    await cup_variants.apply_cup_conversions(recipe, None)
    component = serialize_components(recipe, False)[0]

    assert component["ingredients"] == ["1/2 cup butter", "1 cup flour", "2 eggs", "1 cup milk"]
    assert component["shopping_list_ingredients"] == component["ingredients"]
    assert component["stated_equivalents"] == [eq(amount=240.0), eq(amount=120.0, unit="g"), None, None]
    assert component["metric_ingredients"] == ["120 ml butter", "120 g flour", "2 eggs", "235 ml milk"]
    assert component["imperial_ingredients"] == component["ingredients"]
    assert [bool(entry) for entry in component["original_ingredient_conversions"]] == [True, True, False, False]
    assert component["original_ingredient_conversions"][0]["source"] == "recipe"
    assert component["metric_ingredient_conversions"][3]["source"] == "converter"


def test_serialize_alone_still_cleans_and_converts_from_the_equivalent():
    recipe = extraction(("1", "cup", "(120 g) flour"))

    component = serialize_components(recipe, False)[0]

    assert component["ingredients"] == ["1 cup flour"]
    assert component["metric_ingredients"] == ["120 g flour"]
    assert component["stated_equivalents"] == [eq(amount=120.0, unit="g")]


def test_serialize_uses_the_source_cup_size_and_cleans_shopping_lines():
    recipe = extraction(("1", "cup", "(250 ml) milk"))
    recipe.components[0].ingredients[0].shopping_list_value = "1 cup milk (250 ml)"

    component = serialize_components(recipe, False, "https://example.com.au/r")[0]

    assert component["stated_equivalents"] == [eq(amount=250.0)]
    assert component["shopping_list_ingredients"] == ["1 cup milk"]


def test_a_substituted_line_has_no_equivalent():
    recipe = extraction(("1", "cup", "(120 ml) milk"), ("1", "cup", "flour"))
    recipe.components[0].ingredients[0].allergens = ["milk"]
    recipe.components[0].ingredients[0].substitute = "1 cup oat milk"

    component = serialize_components(recipe, True)[0]

    assert component["ingredients"][0] == "1 cup oat milk"
    assert component["stated_equivalents"][0] is None
    assert component["original_ingredient_conversions"][0] is None


# ── Save ──────────────────────────────────────────────────────────────────────

def stored_component(ingredients, equivalents, steps=()):
    variants = build_variants(
        list(ingredients), list(steps), cup_conversions=CONVERSIONS, cup_ml=CUP_ML, stated_equivalents=equivalents,
    )
    return {"name": "", "yield_note": "", "ingredients": list(ingredients), "steps": list(steps),
            "stated_equivalents": list(equivalents), "ingredient_flags": None, **variants}


def save_component(ingredients, **extra):
    return SaveComponent(name="", yield_note="", ingredients=list(ingredients), steps=[], **extra)


def reconcile(stored, component):
    return _reconcile_component_derivatives(
        [stored], [component], cup_conversions=CONVERSIONS, cup_ml=CUP_ML, cup_misses={},
    )[0]


STORED = stored_component(["1/2 cup butter", "1 cup flour"], [eq(amount=240.0), None])


def test_old_client_unchanged_lines_keep_their_equivalent_and_variants():
    result = reconcile(STORED, save_component(["1/2 cup butter", "1 cup flour"]))

    assert result.stated_equivalents == [eq(amount=240.0), None]
    assert result.metric_ingredients[0] == "120 ml butter"
    assert result.original_ingredient_conversions[0]["source"] == "recipe"
    assert result.original_ingredient_conversions[1] is None


def test_old_client_amount_edit_keeps_the_equivalent():
    result = reconcile(STORED, save_component(["3/4 cup butter", "1 cup flour"]))

    assert result.stated_equivalents[0] == eq(amount=240.0)
    assert result.metric_ingredients[0] == "180 ml butter"


def test_old_client_unit_edit_within_volume_rescales():
    result = reconcile(STORED, save_component(["2 tbsp butter", "1 cup flour"]))

    assert result.stated_equivalents[0]["per_unit"] == "tbsp"
    assert result.stated_equivalents[0]["amount"] == pytest.approx(15.0, abs=0.05)
    assert result.metric_ingredients[0] == "30 ml butter"


def test_old_client_unit_edit_to_another_kind_drops_it():
    result = reconcile(STORED, save_component(["100 g butter", "1 cup flour"]))

    assert result.stated_equivalents == [None, None]
    assert result.original_ingredient_conversions == [None, None]


def test_old_client_name_refinement_keeps_and_a_different_ingredient_drops():
    kept = reconcile(STORED, save_component(["1/2 cup unsalted butter", "1 cup flour"]))
    dropped = reconcile(STORED, save_component(["1/2 cup olive oil", "1 cup flour"]))

    assert kept.stated_equivalents[0] == eq(amount=240.0)
    assert dropped.stated_equivalents[0] is None
    assert dropped.metric_ingredient_conversions[0] is None or dropped.metric_ingredient_conversions[0]["source"] == "converter"


def test_new_client_array_is_taken_and_removal_is_respected():
    taken = reconcile(STORED, save_component(["1/2 cup butter", "1 cup flour"], stated_equivalents=[eq(amount=200.0), None]))
    removed = reconcile(STORED, save_component(["1/2 cup butter", "1 cup flour"], stated_equivalents=[None, None]))

    assert taken.stated_equivalents[0] == eq(amount=200.0) and taken.metric_ingredients[0] == "100 ml butter"
    assert removed.stated_equivalents == [None, None]
    assert removed.metric_ingredients[0] == "115 g butter"  # table conversion again
    assert removed.original_ingredient_conversions == [None, None]


def test_new_client_junk_is_ignored_and_a_misaligned_array_counts_as_missing():
    junk = save_component(["1/2 cup butter"], stated_equivalents=[{"per_unit": "can", "amount": -1, "unit": "g"}])
    assert junk.stated_equivalents == [None]
    misaligned = save_component(["1/2 cup butter"], stated_equivalents=[None, None])
    assert misaligned.stated_equivalents is None
    assert reconcile(STORED, misaligned).stated_equivalents == [eq(amount=240.0)]


def test_server_reapplies_the_name_rule_for_new_clients():
    result = reconcile(STORED, save_component(
        ["1/2 cup olive oil", "1 cup flour"], stated_equivalents=[eq(amount=240.0), None],
    ))

    assert result.stated_equivalents == [None, None]


def test_new_client_unit_edit_to_another_kind_is_dropped_by_the_server_too():
    result = reconcile(STORED, save_component(["100 g butter"], stated_equivalents=[eq(amount=240.0)]))

    assert result.stated_equivalents == [None]


def test_a_pasted_bracket_becomes_data_on_save():
    result = reconcile(STORED, save_component(["1/2 cup butter", "1 cup (120 g) flour"], shopping_list_ingredients=["butter", "1 cup flour (120 g)"]))

    assert result.ingredients == ["1/2 cup butter", "1 cup flour"]
    assert result.shopping_list_ingredients == ["butter", "1 cup flour"]
    assert result.stated_equivalents == [eq(amount=240.0), eq(amount=120.0, unit="g")]
    assert result.metric_ingredients[1] == "120 g flour"


def test_a_substitution_toggle_clears_the_line_equivalent():
    flags = [AllergenFlag(substitute_applied=True, original_display="1/2 cup butter"), AllergenFlag()]
    result = reconcile(STORED, save_component(["1/2 cup oat spread", "1 cup flour"], ingredient_flags=flags))

    assert result.stated_equivalents == [None, None]


def test_missing_stored_array_is_treated_as_none():
    stored = {k: v for k, v in STORED.items() if k != "stated_equivalents"}
    result = reconcile(stored, save_component(["1/2 cup butter", "1 cup flour"]))

    assert result.stated_equivalents == [None, None]


# ── Alignment ─────────────────────────────────────────────────────────────────

def test_array_stays_aligned_on_add_remove_and_reorder():
    stored = stored_component(["1/2 cup butter", "1 cup flour", "2 eggs"], [eq(amount=240.0), eq(amount=120.0, unit="g"), None])

    added = reconcile(stored, save_component(["1/2 cup butter", "1 cup flour", "2 eggs", "1 cup milk"]))
    removed = reconcile(stored, save_component(["1 cup flour", "2 eggs"]))
    reordered = reconcile(stored, save_component(["2 eggs", "1 cup flour", "1/2 cup butter"]))

    assert added.stated_equivalents == [eq(amount=240.0), eq(amount=120.0, unit="g"), None, None]
    assert removed.stated_equivalents == [eq(amount=120.0, unit="g"), None]
    assert reordered.stated_equivalents == [None, eq(amount=120.0, unit="g"), eq(amount=240.0)]
    assert reordered.metric_ingredients == ["2 eggs", "120 g flour", "120 ml butter"]
    for result in (added, removed, reordered):
        assert len(result.original_ingredient_conversions) == len(result.ingredients) == len(result.stated_equivalents)


def test_a_new_client_reorder_with_its_array_keeps_each_line_its_equivalent():
    stored = stored_component(["1/2 cup butter", "1 cup flour"], [eq(amount=240.0), eq(amount=120.0, unit="g")])

    result = reconcile(stored, save_component(
        ["1 cup flour", "1/2 cup butter"], stated_equivalents=[eq(amount=120.0, unit="g"), eq(amount=240.0)],
    ))

    assert result.metric_ingredients == ["120 g flour", "120 ml butter"]


# ── Preview ───────────────────────────────────────────────────────────────────

async def preview(line, **kwargs):
    request = SimpleNamespace(client=None, headers={})
    return await unit_preview(UnitPreviewRequest(line=line, **kwargs), request, SimpleNamespace(id=uuid4(), email="u@x.com"))


@pytest.mark.asyncio
async def test_preview_with_an_equivalent_returns_source_and_original():
    result = await preview("3/4 cup butter", stated_equivalent=StatedEquivalent(per_unit="cup", amount=240, unit="ml"))

    assert result.status == "converted"
    assert result.metric.line == "180 ml butter"
    assert result.metric.conversion["source"] == "recipe"
    assert result.original.line == "3/4 cup butter" and result.original.conversion == result.metric.conversion
    variant_rebuild.resolve_cup_conversions.assert_not_awaited()


@pytest.mark.asyncio
async def test_preview_reads_a_bracket_typed_into_the_line():
    result = await preview("1 cup (120 g) flour")

    assert result.metric.line == "120 g flour" and result.original.line == "1 cup flour"


@pytest.mark.asyncio
async def test_preview_without_an_equivalent_has_no_original_and_converter_source(monkeypatch):
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))

    result = await preview("1 cup milk")

    assert result.original is None and result.metric.conversion["source"] == "converter"


@pytest.mark.asyncio
async def test_preview_ignores_an_equivalent_that_does_not_apply(monkeypatch):
    result = await preview("100 g butter", stated_equivalent=StatedEquivalent(per_unit="cup", amount=240, unit="ml"))

    assert result.metric is None and result.original is None


# ── Backfill ──────────────────────────────────────────────────────────────────

def old_component():
    return {
        "name": "", "yield_note": "",
        "ingredients": ["1/2 cup (120 ml) butter", "1 cup flour (120g)", "2 eggs"],
        "shopping_list_ingredients": ["1/2 cup butter (120 ml)", "flour", "eggs"],
        "steps": [], "ingredient_flags": [],
        "metric_ingredients": ["120 ml (120 ml) butter", "120 g flour (120g)", "2 eggs"],
        "imperial_ingredients": ["1/2 cup (120 ml) butter", "1 cup flour (120g)", "2 eggs"],
        "metric_ingredient_conversions": [None, None, None], "imperial_ingredient_conversions": [None, None, None],
        "ingredient_evidence": ["e0", "e1", "e2"],
    }


def test_backfill_component_extracts_and_rebuilds_changed_lines_only():
    component = old_component()
    component["metric_ingredients"][2] = "kept eggs"

    updated, samples = stated_equivalent_backfill.backfill_component(component, CUP_ML, {})

    assert updated["ingredients"] == ["1/2 cup butter", "1 cup flour", "2 eggs"]
    assert updated["shopping_list_ingredients"] == ["1/2 cup butter", "flour", "eggs"]
    assert updated["stated_equivalents"] == [eq(amount=240.0), eq(amount=120.0, unit="g"), None]
    assert updated["metric_ingredients"] == ["120 ml butter", "120 g flour", "kept eggs"]
    assert updated["imperial_ingredients"] == ["1/2 cup butter", "1 cup flour", "2 eggs"]
    assert updated["metric_ingredient_conversions"][0]["source"] == "recipe"
    assert [bool(entry) for entry in updated["original_ingredient_conversions"]] == [True, True, False]
    assert updated["ingredient_evidence"] == ["e0", "e1", "e2"]
    assert len(samples) == 2


def test_backfill_component_is_idempotent():
    updated, _ = stated_equivalent_backfill.backfill_component(old_component(), CUP_ML, {})

    assert stated_equivalent_backfill.backfill_component(updated, CUP_ML, {}) is None


def test_backfill_component_leaves_a_clean_component_alone():
    assert stated_equivalent_backfill.backfill_component(STORED, CUP_ML, {}) is None


def test_backfill_component_skips_substituted_lines():
    component = old_component()
    component["ingredient_flags"] = [{"substitute_applied": True}, None, None]

    updated, _ = stated_equivalent_backfill.backfill_component(component, CUP_ML, {})

    assert updated["ingredients"][0] == "1/2 cup (120 ml) butter" and updated["stated_equivalents"][0] is None


class FakeSession:
    def __init__(self, recipes):
        self.recipes, self.updates, self.commits = recipes, [], 0
        self.stale_updates = 0  # how many UPDATEs match 0 rows, as if a save landed after the read
        self.reads = 0

    async def execute(self, statement, *args):
        text = str(statement)
        if text.startswith("UPDATE"):
            if self.stale_updates:
                self.stale_updates -= 1
                return SimpleNamespace(rowcount=0)
            self.updates.append(statement.compile().params)
            return SimpleNamespace(rowcount=1)
        if text.split("FROM")[0].strip() == "SELECT recipes.id":
            wanted = [v for param in statement.compile().params.values() for v in (param if isinstance(param, list) else [param])]
            return SimpleNamespace(scalars=lambda: iter([r.id for r in self.recipes if not wanted or r.id in wanted]))
        if "recipes.id =" in text or "recipes.id IN" in text or "FOR UPDATE" in text:
            self.reads += 1
            wanted = statement.compile().params
            match = next((r for r in self.recipes if r.id in wanted.values()), None)
            return SimpleNamespace(scalar_one_or_none=lambda: match)
        return SimpleNamespace(scalars=lambda: iter([r.id for r in self.recipes]))

    async def commit(self):
        self.commits += 1


@pytest.fixture
def fake_db(monkeypatch):
    def install(*recipes):
        session = FakeSession(list(recipes))

        @asynccontextmanager
        async def maker():
            yield session

        monkeypatch.setattr(stated_equivalent_backfill, "async_session_maker", maker)
        monkeypatch.setattr(stated_equivalent_backfill, "load_cup_conversions", AsyncMock(return_value={}))
        return session
    return install


def recipe_row(components):
    return SimpleNamespace(id=uuid4(), source_url=None, components=components, edit_version=3)


@pytest.mark.asyncio
async def test_backfill_writes_without_bumping_edit_version_or_updated_at(fake_db):
    recipe = recipe_row([old_component()])
    session = fake_db(recipe)

    report = await stated_equivalent_backfill.backfill_stated_equivalents()

    assert (report.recipes_changed, report.lines_changed) == (1, 2)
    assert session.commits == 1 and len(session.updates) == 1
    written = session.updates[0]
    assert "edit_version" not in written
    assert recipe.edit_version == 3


@pytest.mark.asyncio
async def test_backfill_dry_run_changes_nothing_but_reports(fake_db):
    session = fake_db(recipe_row([old_component()]))

    report = await stated_equivalent_backfill.backfill_stated_equivalents(dry_run=True)

    assert (report.recipes_changed, report.lines_changed) == (1, 2)
    assert report.samples and session.updates == [] and session.commits == 0


@pytest.mark.asyncio
async def test_backfill_skips_locked_recipes(fake_db):
    recipe = recipe_row([old_component()])
    session = fake_db(recipe)
    recipe_edit_locks.acquire(recipe.id, uuid4(), None, "Someone")
    try:
        report = await stated_equivalent_backfill.backfill_stated_equivalents()
    finally:
        recipe_edit_locks.clear()

    assert report.skipped_locked == 1 and report.recipes_changed == 0 and session.updates == []


@pytest.mark.asyncio
async def test_backfill_second_run_finds_nothing(fake_db):
    recipe = recipe_row([old_component()])
    session = fake_db(recipe)
    await stated_equivalent_backfill.backfill_stated_equivalents()
    recipe.components = [stated_equivalent_backfill.backfill_component(old_component(), CUP_ML, {})[0]]
    session.updates.clear()

    report = await stated_equivalent_backfill.backfill_stated_equivalents()

    assert report.recipes_changed == 0 and session.updates == []


@pytest.mark.asyncio
async def test_backfill_retries_once_when_a_save_lands_after_the_read(fake_db):
    session = fake_db(recipe_row([old_component()]))
    session.stale_updates = 1

    report = await stated_equivalent_backfill.backfill_stated_equivalents()

    assert session.reads == 2 and len(session.updates) == 1
    assert "edit_version_1" in session.updates[0] and session.updates[0]["edit_version_1"] == 3
    assert report.recipes_changed == 1 and report.deferred_ids == []


@pytest.mark.asyncio
async def test_backfill_defers_a_recipe_that_keeps_conflicting(fake_db):
    recipe = recipe_row([old_component()])
    session = fake_db(recipe)
    session.stale_updates = 2

    report = await stated_equivalent_backfill.backfill_stated_equivalents()

    assert session.updates == [] and report.recipes_changed == 0
    assert report.skipped_conflict == 1 and report.deferred_ids == [recipe.id]


@pytest.mark.asyncio
async def test_backfill_commits_once_per_batch_and_pauses_between(fake_db, monkeypatch):
    session = fake_db(*(recipe_row([old_component()]) for _ in range(5)))
    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(stated_equivalent_backfill.asyncio, "sleep", fake_sleep)

    report = await stated_equivalent_backfill.backfill_stated_equivalents(batch_size=2, batch_pause=0.25)

    assert report.recipes_changed == 5 and session.commits == 3 and sleeps == [0.25, 0.25]


@pytest.fixture
def marker(monkeypatch):
    state = SimpleNamespace(done=False, marked=0)

    async def is_done(name):
        assert name == "stated_equivalents_v1"
        return state.done

    async def mark_done(name):
        assert name == "stated_equivalents_v1"
        state.done, state.marked = True, state.marked + 1

    monkeypatch.setattr(data_migrations, "is_done", is_done)
    monkeypatch.setattr(data_migrations, "mark_done", mark_done)
    return state


@pytest.mark.asyncio
async def test_automatic_backfill_skips_when_marked_done(fake_db, marker):
    session = fake_db(recipe_row([old_component()]))
    marker.done = True

    await stated_equivalent_backfill.run_automatic_backfill()

    assert session.updates == [] and session.reads == 0 and marker.marked == 0


@pytest.mark.asyncio
async def test_automatic_backfill_defers_locked_recipes_then_processes_and_marks_done(fake_db, marker, monkeypatch):
    locked, free = recipe_row([old_component()]), recipe_row([old_component()])
    session = fake_db(locked, free)
    recipe_edit_locks.acquire(locked.id, uuid4(), None, "Someone")
    sleeps = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)
        if seconds == 300:
            recipe_edit_locks.clear()  # the editor finished during the wait
            assert marker.marked == 0 and len(session.updates) == 1

    monkeypatch.setattr(stated_equivalent_backfill.asyncio, "sleep", fake_sleep)
    try:
        await stated_equivalent_backfill.run_automatic_backfill(retry_interval=300)
    finally:
        recipe_edit_locks.clear()

    assert sleeps == [300] and len(session.updates) == 2 and marker.marked == 1


@pytest.mark.asyncio
async def test_automatic_backfill_cancellation_leaves_run_unmarked(fake_db, marker, monkeypatch):
    locked = recipe_row([old_component()])
    fake_db(locked)
    recipe_edit_locks.acquire(locked.id, uuid4(), None, "Someone")

    async def cancelling_sleep(seconds):
        raise asyncio.CancelledError

    monkeypatch.setattr(stated_equivalent_backfill.asyncio, "sleep", cancelling_sleep)
    try:
        with pytest.raises(asyncio.CancelledError):
            await stated_equivalent_backfill.run_automatic_backfill()
    finally:
        recipe_edit_locks.clear()

    assert marker.marked == 0


@pytest.mark.asyncio
async def test_data_migration_marker_helpers_use_the_table(monkeypatch):
    executed = []

    class Session:
        async def execute(self, statement, params):
            executed.append((str(statement), params))
            return SimpleNamespace(first=lambda: (1,))

        async def commit(self):
            executed.append(("commit", None))

    @asynccontextmanager
    async def maker():
        yield Session()

    monkeypatch.setattr(data_migrations, "async_session_maker", maker)

    assert await data_migrations.is_done("x") is True
    await data_migrations.mark_done("x")

    assert "FROM data_migrations" in executed[0][0] and "INSERT INTO data_migrations" in executed[1][0]
    assert executed[2][0] == "commit"
