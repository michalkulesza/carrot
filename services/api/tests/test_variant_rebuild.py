import asyncio
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from api.models import RecipeSaveRequest, SaveComponent
from api.routes.recipes import unit_preview as unit_preview_module
from api.routes.recipes import update as recipes_route
from api.routes.recipes.unit_preview import UnitPreviewRequest, unit_preview
from api.routes.recipes.update import _reconcile_component_derivatives
from api.services import variant_rebuild
from api.services.ingredient_conversions import CupConversion
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.unit_variants import build_variants

CONVERSIONS = {"milk": CupConversion("ml", None), "flour": CupConversion("g", Decimal("125"))}
CUP_ML = Decimal("236.6")


def stored_component(ingredients, steps=(), flags=None, conversions=CONVERSIONS):
    variants = build_variants(list(ingredients), list(steps), cup_conversions=conversions, cup_ml=CUP_ML)
    return {"name": "", "yield_note": "", "ingredients": list(ingredients), "steps": list(steps),
            "ingredient_flags": flags, **variants}


def save_component(ingredients, steps=(), **extra):
    return SaveComponent(name="", yield_note="", ingredients=list(ingredients), steps=list(steps), **extra)


def reconcile(stored, component, conversions=CONVERSIONS):
    misses: dict[str, str] = {}
    result = _reconcile_component_derivatives(
        [stored], [component], cup_conversions=conversions, cup_ml=CUP_ML, cup_misses=misses,
    )[0]
    return result, misses


def tag(component, **marks):
    """Overwrite stored metric lines with sentinels, so a line that was converted again is distinguishable."""
    component["metric_ingredients"] = [marks.get(str(i), f"kept-{i}") for i in range(len(component["ingredients"]))]
    return component


def test_unchanged_component_keeps_every_variant():
    stored = stored_component(["1 cup milk", "2 lb beef", "2 eggs"], ["Bake at 400°F."])

    result, misses = reconcile(stored, save_component(stored["ingredients"], stored["steps"]))

    for field in (*variant_rebuild.INGREDIENT_FIELDS, "metric_steps", "imperial_steps"):
        assert getattr(result, field) == stored[field]
    assert misses == {}


def test_editing_one_cup_line_regenerates_only_that_line():
    stored = tag(stored_component(["1 cup milk", "1 cup flour", "2 eggs"]))

    result, _ = reconcile(stored, save_component(["1 cup milk", "2 cups flour", "2 eggs"]))

    assert result.metric_ingredients == ["kept-0", "250 g flour", "kept-2"]
    assert result.metric_ingredient_conversions[0] == stored["metric_ingredient_conversions"][0]
    assert result.metric_ingredient_conversions[1]["original_qty"] == 2.0
    assert result.metric_ingredient_conversions[2] is None


def test_amount_only_edit_converts_from_the_table():
    stored = stored_component(["1 cup milk"])

    result, misses = reconcile(stored, save_component(["3 cups milk"]))

    assert result.metric_ingredients == ["710 ml milk"]
    assert misses == {}


def test_reordered_lines_carry_their_variants():
    stored = tag(stored_component(["1 cup milk", "1 cup flour", "2 eggs"]))

    result, _ = reconcile(stored, save_component(["2 eggs", "1 cup milk", "1 cup flour"]))

    assert result.metric_ingredients == ["kept-2", "kept-0", "kept-1"]
    assert result.metric_ingredient_conversions[1] == stored["metric_ingredient_conversions"][0]


def test_duplicate_lines_are_each_matched_once_in_order():
    stored = tag(stored_component(["1 cup milk", "1 cup milk"]))

    result, _ = reconcile(stored, save_component(["1 cup milk", "1 cup milk", "1 cup milk"]))

    assert result.metric_ingredients == ["kept-0", "kept-1", "235 ml milk"]


def test_deleted_lines_drop_their_variants_and_added_lines_are_converted():
    stored = tag(stored_component(["1 cup milk", "1 cup flour", "2 eggs"]))

    result, _ = reconcile(stored, save_component(["1 cup flour", "1 lb butter"]))

    assert result.metric_ingredients == ["kept-1", "453.6 g butter"]
    assert len(result.metric_ingredient_conversions) == len(result.imperial_ingredients) == 2
    assert result.imperial_ingredient_conversions[0] is None


def test_editing_a_swapped_line_converts_it_and_clears_the_flag():
    swapped = {"allergen": "milk", "substitute": "1 cup oat milk", "substitute_applied": True,
               "original_display": "1 cup milk", "original_values": {"metric_ingredients": "235 ml milk"}}
    stored = stored_component(["1 cup oat milk", "1 cup flour"], flags=[swapped, {}], conversions={**CONVERSIONS, "oat milk": CupConversion("ml", None)})
    stored["metric_ingredients"][0] = "swap-variant"

    result, _ = reconcile(
        stored,
        save_component(["2 cups oat milk", "1 cup flour"], ingredient_flags=[swapped, {}]),
        conversions={**CONVERSIONS, "oat milk": CupConversion("ml", None)},
    )

    assert result.metric_ingredients[0] == "475 ml oat milk"
    assert result.ingredient_flags[0].substitute_applied is False
    assert result.ingredient_flags[0].original_display is None
    assert result.ingredient_flags[0].original_values is None


def test_an_untouched_swapped_line_keeps_its_swap_variants():
    swapped = {"allergen": "milk", "substitute_applied": True, "original_display": "1 cup milk"}
    stored = stored_component(["1 cup oat milk"], flags=[swapped])
    stored["metric_ingredients"][0] = "swap-variant"

    result, _ = reconcile(stored, save_component(["1 cup oat milk"], ingredient_flags=[swapped]))

    assert result.metric_ingredients == ["swap-variant"]
    assert result.ingredient_flags[0].substitute_applied is True


def test_editing_a_step_regenerates_only_that_step():
    stored = stored_component([], ["Bake at 400°F.", "Rest."])
    stored["metric_steps"] = ["kept-0", "kept-1"]

    result, _ = reconcile(stored, save_component([], ["Bake at 400°F.", "Rest at 350°F."]))

    assert result.metric_steps == ["kept-0", "Rest at 176.7°C."]
    assert result.imperial_steps == ["Bake at 400°F.", "Rest at 350°F."]


def test_old_client_payload_cannot_overwrite_stored_variants_or_skip_conversion():
    stored = tag(stored_component(["1 cup milk", "1 cup flour"]))
    stale = save_component(
        ["1 cup milk", "2 cups flour"],
        metric_ingredients=["wrong", "wrong"], imperial_ingredients=["wrong", "wrong"],
        metric_ingredient_conversions=[None, None], imperial_ingredient_conversions=[None, None],
    )

    result, _ = reconcile(stored, stale)

    assert result.metric_ingredients == ["kept-0", "250 g flour"]
    assert result.metric_ingredient_conversions[0] == stored["metric_ingredient_conversions"][0]


def test_cup_miss_is_reported_and_the_line_stays_unconverted():
    stored = stored_component(["1 cup milk"])

    result, misses = reconcile(stored, save_component(["1 cup milk", "1 cup quinoa flour"]))

    assert misses == {"quinoa flour": "1 cup quinoa flour"}
    assert result.metric_ingredients[1] == "1 cup quinoa flour"
    assert result.metric_ingredient_conversions[1] is None


def test_a_line_that_states_its_own_metric_amount_is_not_a_miss():
    _, misses = reconcile(stored_component([]), save_component(["1 cup (240 ml) quinoa flour"]))

    assert misses == {}


@pytest.fixture
def update_environment(monkeypatch):
    async def noop(*_args, **_kwargs):
        pass

    monkeypatch.setattr(recipes_route, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(recipes_route, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(recipes_route, "queue_recipe_embedding", noop)
    monkeypatch.setattr(recipes_route, "sanitize_recipe", lambda _recipe: None)
    monkeypatch.setattr(recipes_route.broadcaster, "publish", noop)
    monkeypatch.setattr(recipes_route, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(recipes_route, "_build_recipe_out", lambda recipe, **_kwargs: recipe)
    scheduled = []
    monkeypatch.setattr(variant_rebuild, "schedule_cup_lookup", lambda *args: scheduled.append(args))
    return scheduled


class UpdateSession:
    def __init__(self, recipe) -> None:
        self.recipe = recipe
        self.flush = AsyncMock()
        self.commit = AsyncMock()
        self.refresh = AsyncMock()

    async def execute(self, _statement):
        return SimpleNamespace(scalar_one_or_none=lambda: self.recipe)


def stored_recipe(components):
    return SimpleNamespace(
        id=uuid4(), edit_version=1, nutrition_provenance={}, total_time_minutes=None, issue_codes=[],
        thumbnail_url=None, source_url=None, kcal_per_serving=None, protein_per_serving=None,
        fat_per_serving=None, carbs_per_serving=None, allergen_status="unknown", allergens_complete=False,
        components=components,
    )


async def save(recipe, ingredients):
    body = RecipeSaveRequest(title="Soup", components=[save_component(ingredients)])
    user = SimpleNamespace(id=uuid4(), nickname="a", email="a@example.com", active_household_id=None)
    return await recipes_route.update_recipe(recipe.id, body, None, user, UpdateSession(recipe), uuid4())


@pytest.mark.asyncio
async def test_save_succeeds_on_a_cup_miss_and_queues_the_lookup(monkeypatch, update_environment):
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))
    recipe = stored_recipe([stored_component(["1 cup milk"])])

    await save(recipe, ["1 cup milk", "1 cup quinoa flour"])

    component = recipe.components[0]
    assert component["metric_ingredients"] == ["235 ml milk", "1 cup quinoa flour"]
    assert component["metric_ingredient_conversions"][1] is None
    assert recipe.edit_version == 2
    [(recipe_id, scope, lines)] = update_environment
    assert recipe_id == recipe.id and lines == ["1 cup quinoa flour"]
    variant_rebuild.resolve_cup_conversions.assert_awaited_once_with(["1 cup quinoa flour"], allow_llm=False)


@pytest.mark.asyncio
async def test_save_without_misses_queues_nothing(monkeypatch, update_environment):
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))
    recipe = stored_recipe([stored_component(["1 cup milk"])])

    await save(recipe, ["2 cups milk"])

    assert [lines for _, _, lines in update_environment] == [[]]


class FakeSession:
    def __init__(self, recipe) -> None:
        self.recipe = recipe
        self.commit = AsyncMock()
        self.updates = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, statement):
        if statement.is_update:
            self.updates.append(statement)
            self.recipe.components = statement.compile().params["components"]
        return SimpleNamespace(scalar_one_or_none=lambda: self.recipe)


@pytest.fixture
def job_environment(monkeypatch):
    published = []

    async def publish(scope, event):
        published.append((scope, event))

    monkeypatch.setattr(variant_rebuild.broadcaster, "publish", publish)
    monkeypatch.setattr(variant_rebuild, "LOCK_POLL_SECONDS", 0.01)
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value={"quinoa flour": CupConversion("g", Decimal("120"))}))
    recipe_edit_locks.clear()
    yield SimpleNamespace(published=published, monkeypatch=monkeypatch)
    recipe_edit_locks.clear()


def use_session(env, recipe):
    session = FakeSession(recipe)
    env.monkeypatch.setattr(variant_rebuild, "async_session_maker", lambda: session)
    return session


def unconverted_recipe():
    return stored_recipe([stored_component(["1 cup milk", "1 cup quinoa flour"], conversions={"milk": CONVERSIONS["milk"]})])


@pytest.mark.asyncio
async def test_background_lookup_fills_the_line_without_bumping_edit_version(job_environment):
    recipe = unconverted_recipe()
    session = use_session(job_environment, recipe)

    await variant_rebuild.run_cup_lookup(recipe.id, "recipes:household:x", ["1 cup quinoa flour"])

    component = recipe.components[0]
    assert component["metric_ingredients"] == ["235 ml milk", "120 g quinoa flour"]
    assert component["metric_ingredient_conversions"][1]["converted_unit"] == "g"
    assert component["metric_ingredient_conversions"][0] is not None
    assert recipe.edit_version == 1
    [update_statement] = session.updates
    assert "updated_at=recipes.updated_at" in str(update_statement.compile()).replace(" ", "")
    session.commit.assert_awaited_once()
    assert job_environment.published == [("recipes:household:x", {"type": "recipe_changed", "id": str(recipe.id)})]
    variant_rebuild.resolve_cup_conversions.assert_awaited_once_with(["1 cup quinoa flour"], allow_llm=True)


@pytest.mark.asyncio
async def test_background_lookup_only_updates_lines_whose_text_still_matches(job_environment):
    recipe = unconverted_recipe()
    recipe.components[0]["ingredients"][1] = "2 cups quinoa flour"
    session = use_session(job_environment, recipe)

    await variant_rebuild.run_cup_lookup(recipe.id, "scope", ["1 cup quinoa flour"])

    assert recipe.components[0]["metric_ingredients"][1] == "1 cup quinoa flour"
    session.commit.assert_not_awaited()
    assert job_environment.published == []


@pytest.mark.asyncio
async def test_background_lookup_failed_resolution_changes_nothing(job_environment):
    variant_rebuild.resolve_cup_conversions.return_value = {}
    recipe = unconverted_recipe()
    session = use_session(job_environment, recipe)

    await variant_rebuild.run_cup_lookup(recipe.id, "scope", ["1 cup quinoa flour"])

    session.commit.assert_not_awaited()
    assert job_environment.published == []


@pytest.mark.asyncio
async def test_background_lookup_defers_while_the_recipe_is_edit_locked(job_environment):
    recipe = unconverted_recipe()
    session = use_session(job_environment, recipe)
    recipe_edit_locks.acquire(recipe.id, uuid4(), "client", "someone")

    task = asyncio.create_task(variant_rebuild.run_cup_lookup(recipe.id, "scope", ["1 cup quinoa flour"]))
    await asyncio.sleep(0.1)

    assert not task.done()
    session.commit.assert_not_awaited()
    assert recipe.components[0]["metric_ingredients"][1] == "1 cup quinoa flour"

    recipe_edit_locks.clear()
    await asyncio.wait_for(task, 2)

    assert recipe.components[0]["metric_ingredients"][1] == "120 g quinoa flour"
    assert recipe.edit_version == 1
    assert len(job_environment.published) == 1


@pytest.mark.asyncio
async def test_background_lookup_never_raises(job_environment):
    variant_rebuild.resolve_cup_conversions.side_effect = RuntimeError("boom")

    await variant_rebuild.run_cup_lookup(uuid4(), "scope", ["1 cup quinoa flour"])


def preview_user():
    return SimpleNamespace(id=uuid4(), email="user@example.com")


async def preview(line, user=None, **kwargs):
    request = SimpleNamespace(client=None, headers={})
    return await unit_preview(UnitPreviewRequest(line=line, **kwargs), request, user or preview_user())


@pytest.mark.asyncio
async def test_preview_converted_for_a_deterministic_line():
    result = await preview("2 lb beef")

    assert result.status == "converted"
    assert result.metric.line == "907.2 g beef"
    assert result.metric.conversion["converted_unit"] == "g"
    assert result.imperial is None


@pytest.mark.asyncio
async def test_preview_uses_the_converter_a_save_uses(monkeypatch):
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value=CONVERSIONS))

    result = await preview("1 cup milk", source_url="https://example.com.au/milk")

    expected = variant_rebuild.convert_line("1 cup milk", CONVERSIONS, Decimal("250"))
    assert result.status == "converted"
    assert result.metric.line == expected.metric_line == "250 ml milk"
    assert result.metric.conversion == expected.metric_conversion


@pytest.mark.asyncio
@pytest.mark.parametrize("line", ["2 eggs", "salt to taste", "a handful of basil", ""])
async def test_preview_unchanged_when_nothing_converts(line):
    result = await preview(line)

    assert result.status == "unchanged"
    assert result.metric is None and result.imperial is None


@pytest.mark.asyncio
async def test_preview_pending_for_a_cup_miss_without_resolve():
    result = await preview("1 cup quinoa flour")

    assert result.status == "pending"
    variant_rebuild.resolve_cup_conversions.assert_awaited_once_with(["1 cup quinoa flour"], allow_llm=False)


@pytest.mark.asyncio
async def test_preview_resolve_asks_the_ai_and_converts(monkeypatch):
    resolver = AsyncMock(return_value={"quinoa flour": CupConversion("g", Decimal("120"))})
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolver)

    result = await preview("1 cup quinoa flour", resolve=True)

    resolver.assert_awaited_once_with(["1 cup quinoa flour"], allow_llm=True)
    assert result.status == "converted"
    assert result.metric.line == "120 g quinoa flour"


@pytest.mark.asyncio
async def test_preview_resolve_that_finds_nothing_is_failed():
    result = await preview("1 cup quinoa flour", resolve=True)

    assert result.status == "failed"
    assert result.metric is None


@pytest.mark.asyncio
async def test_preview_over_the_resolve_limit_answers_pending_not_an_error(monkeypatch):
    monkeypatch.setattr(unit_preview_module, "_UNIT_PREVIEW_RESOLVE_LIMIT", unit_preview_module.Limit(2, 600))
    user = preview_user()

    for _ in range(2):
        assert (await preview("1 cup quinoa flour", user, resolve=True)).status == "failed"
    third = await preview("1 cup quinoa flour", user, resolve=True)

    assert third.status == "pending"
    assert variant_rebuild.resolve_cup_conversions.await_args.kwargs == {"allow_llm": False}
    assert (await preview("1 cup quinoa flour", preview_user(), resolve=True)).status == "failed"


@pytest.mark.asyncio
async def test_preview_over_the_general_limit_answers_pending_not_an_error(monkeypatch):
    monkeypatch.setattr(unit_preview_module, "_UNIT_PREVIEW_LIMIT", unit_preview_module.Limit(2, 60))
    user = preview_user()

    assert (await preview("2 lb beef", user)).status == "converted"
    assert (await preview("2 lb beef", user)).status == "converted"
    over = await preview("2 lb beef", user)

    assert over.status == "pending"
    assert over.metric is None and over.imperial is None
    assert (await preview("2 lb beef", preview_user())).status == "converted"


@pytest.mark.asyncio
async def test_preview_resolve_falls_back_to_the_table_when_the_showcase_quota_is_spent(monkeypatch):
    from api import showcase_limits

    monkeypatch.setitem(showcase_limits.BUCKETS, showcase_limits.AI_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(1, 600),), per_account=(showcase_limits.Limit(1, 600),),
    ))
    user = SimpleNamespace(id=uuid4(), email=showcase_limits.SHOWCASE_EMAIL)

    first = await preview("1 cup quinoa flour", user, resolve=True)
    second = await preview("1 cup quinoa flour", user, resolve=True)

    assert (first.status, second.status) == ("failed", "pending")
    assert variant_rebuild.resolve_cup_conversions.await_args.kwargs == {"allow_llm": False}


def test_unit_preview_is_not_captured_by_a_recipe_id_route():
    from api.main import app

    scope = {"type": "http", "path": "/api/recipes/unit-preview", "method": "POST", "root_path": ""}
    matched = next(route for route in app.routes if route.matches(scope)[0].name == "FULL")

    assert matched.endpoint is unit_preview
