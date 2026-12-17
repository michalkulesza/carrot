from fastapi import BackgroundTasks
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from api.models import (
    AllergenSubstituteCache,
    HouseholdMember,
    ImportMetadata,
    ImportResult,
    InvitationStatus,
    RecipeExtraction,
    RecipeHouseholdsRequest,
    RecipeSaveRequest,
    SaveComponent,
    UserPreferencesUpdate,
)
from api.routes.preferences import update as update_route
from api.routes.households import accept_invitation as accept_invitation_route
from api.routes.households import join as join_route
from api.routes.households import update as household_update_route
from api.routes.recipes import set_households as set_households_route
from api.routes.recipes import substitutes as substitutes_route
from api.routes.recipes import update as recipe_update_route
from api.routes.recipes.substitutes import SubstituteRequest
from api.routes.recipes.update import _merge_ingredient_flags, _StoredFlags
from api.services.recipe_queries import _build_recipe_out
from api.services import allergen_rechecks, allergen_substitutes, gemini, import_worker, linked_recipes
from api.services.allergen_keys import (
    EMPTY_FLAG,
    check_key,
    components_fully_checked,
    stale_lines,
    viewer_components,
)
from api.services.allergen_rechecks import ImportAudience
from api.services.recipe_components import serialize_components


def _checked_flag(line, allergens, **extra):
    return {**EMPTY_FLAG, "allergens": allergens, "allergen": allergens[0] if allergens else None,
            "checked_text": check_key(line), **extra}


def _component(lines, flags=None):
    return {
        "ingredients": list(lines),
        "ingredient_flags": flags if flags is not None else [_checked_flag(line, []) for line in lines],
    }


def _save_component(ingredients, flags=None):
    return SaveComponent.model_validate({
        "name": "", "yield_note": "", "ingredients": ingredients, "steps": [], "ingredient_flags": flags or [],
    })


def test_check_key_ignores_amount_and_unit_but_not_name() -> None:
    assert check_key("1 cup  Milk") == check_key("2 tbsp milk")
    assert check_key("1 cup milk") != check_key("1 cup oat milk")
    assert check_key("Salt to taste") == "salt to taste"
    assert check_key("") == ""


def test_stale_lines_cover_missing_null_and_renamed_lines() -> None:
    components = [{
        "ingredients": ["1 cup milk", "2 eggs", "3 tbsp flour", "salt"],
        "ingredient_flags": [
            _checked_flag("1 cup milk", ["milk"]),
            {**EMPTY_FLAG, "checked_text": "eggs"},
            _checked_flag("3 tbsp wheat flour", ["gluten"]),
        ],
    }]

    assert [(ci, li) for ci, li, _, _ in stale_lines(components)] == [(0, 1), (0, 2), (0, 3)]
    assert components_fully_checked([_component(["1 cup milk"], [_checked_flag("5 cups milk", ["milk"])])])


def test_stale_lines_analyse_the_original_of_an_applied_substitution() -> None:
    flag = {**EMPTY_FLAG, "substitute_applied": True, "original_display": "100 g peanut butter"}

    stale = stale_lines([{"ingredients": ["60 g tahini"], "ingredient_flags": [flag]}])

    assert stale == [(0, 0, "100 g peanut butter", "peanut butter")]


class FakeWorld:
    def __init__(self) -> None:
        self.authors: dict = {}
        self.avoiding_people: set = set()
        self.parents: dict = {}
        self.direct_calls: list = []
        self.parent_calls: list = []

    def install(self, monkeypatch) -> None:
        async def directly_avoiding(_session, recipe_ids):
            ids = list(recipe_ids)
            self.direct_calls.append(ids)
            return {recipe_id for recipe_id in ids if self.authors.get(recipe_id) in self.avoiding_people}

        async def parent_ids_many(_session, recipe_ids):
            self.parent_calls.append(list(recipe_ids))
            return {recipe_id: self.parents.get(recipe_id, []) for recipe_id in recipe_ids}

        monkeypatch.setattr(allergen_rechecks, "_directly_avoiding", directly_avoiding)
        monkeypatch.setattr(linked_recipes, "parent_recipe_ids_many", parent_ids_many)


@pytest.fixture
def world(monkeypatch):
    fake = FakeWorld()
    fake.install(monkeypatch)
    return fake


def _audience_recipe(world, author):
    recipe_id = uuid4()
    world.authors[recipe_id] = author
    return SimpleNamespace(id=recipe_id)


@pytest.mark.asyncio
async def test_audience_avoids_nothing_when_nobody_has_an_allergy(world) -> None:
    recipe = _audience_recipe(world, uuid4())

    assert await allergen_rechecks.recipe_audience_avoids_anything(None, recipe) is False


@pytest.mark.asyncio
async def test_audience_avoids_when_the_direct_audience_has_an_allergy(world) -> None:
    author = uuid4()
    recipe = _audience_recipe(world, author)
    world.avoiding_people.add(author)

    assert await allergen_rechecks.recipe_audience_avoids_anything(None, recipe) is True


@pytest.mark.asyncio
async def test_audience_includes_transitive_parent_audiences_and_survives_cycles(world) -> None:
    parent_author = uuid4()
    child = _audience_recipe(world, uuid4())
    parent = _audience_recipe(world, parent_author)
    grandparent = _audience_recipe(world, uuid4())
    world.parents = {child.id: [parent.id], parent.id: [grandparent.id, child.id], grandparent.id: [parent.id]}

    assert await allergen_rechecks.recipe_audience_avoids_anything(None, child) is False

    world.avoiding_people.add(parent_author)
    assert await allergen_rechecks.recipe_audience_avoids_anything(None, child) is True


@pytest.mark.asyncio
async def test_audience_of_many_recipes_costs_one_query_pair_per_link_level(world) -> None:
    avoiding_author = uuid4()
    recipes = [_audience_recipe(world, uuid4()) for _ in range(50)]
    parent = _audience_recipe(world, avoiding_author)
    world.avoiding_people.add(avoiding_author)
    world.parents = {recipes[7].id: [parent.id]}

    avoiding = await allergen_rechecks.avoiding_recipe_ids(None, [recipe.id for recipe in recipes])

    assert avoiding == {recipes[7].id}
    assert len(world.direct_calls) == 2
    assert len(world.parent_calls) == 2


def _stored_recipe(**overrides):
    values = dict(id=uuid4(), author_id=None, allergens_complete=False, allergen_status="unknown", components=[])
    return SimpleNamespace(**{**values, **overrides})


@pytest.fixture
def queue(monkeypatch):
    enqueue = AsyncMock()
    monkeypatch.setattr(allergen_rechecks, "enqueue_recipe_allergen_checks", enqueue)
    return enqueue


def _avoiding(monkeypatch, avoids: bool):
    async def avoiding(_session, recipe_ids):
        return set(recipe_ids) if avoids else set()

    mock = AsyncMock(side_effect=avoiding)
    monkeypatch.setattr(allergen_rechecks, "avoiding_recipe_ids", mock)
    return mock


def _ensure_session(*recipes):
    by_id = {recipe.id: recipe for recipe in recipes}

    async def scalars(_statement):
        requested = _statement.compile().params
        ids = next((value for value in requested.values() if isinstance(value, (list, tuple, set))), [])
        return SimpleNamespace(all=lambda: [by_id[recipe_id] for recipe_id in ids if recipe_id in by_id])

    return SimpleNamespace(scalars=AsyncMock(side_effect=scalars))


@pytest.mark.asyncio
@pytest.mark.parametrize("avoids, expected_queued", [(True, 1), (False, 0)])
async def test_ensure_checks_a_recipe_only_when_its_audience_avoids_something(monkeypatch, queue, avoids, expected_queued) -> None:
    recipe = _stored_recipe()
    _avoiding(monkeypatch, avoids)

    queued = await allergen_rechecks.ensure_allergen_checks(_ensure_session(recipe), [recipe.id])

    assert queued == expected_queued
    assert queue.await_args.args[1] == ([recipe.id] if avoids else [])
    assert recipe.allergen_status == ("checking" if avoids else "unknown")


@pytest.mark.asyncio
async def test_ensure_queues_nothing_for_a_recipe_that_is_already_checked(monkeypatch, queue) -> None:
    recipe = _stored_recipe(allergens_complete=True, allergen_status="analyzed")
    audience = _avoiding(monkeypatch, True)

    assert await allergen_rechecks.ensure_allergen_checks(_ensure_session(recipe), [recipe.id]) == 0

    queue.assert_not_awaited()
    audience.assert_not_awaited()
    assert recipe.allergen_status == "analyzed"


@pytest.mark.asyncio
async def test_ensure_queues_a_checked_recipe_whose_status_was_never_resolved(monkeypatch, queue) -> None:
    recipe = _stored_recipe(allergens_complete=True, allergen_status="unknown")
    _avoiding(monkeypatch, True)

    assert await allergen_rechecks.ensure_allergen_checks(_ensure_session(recipe), [recipe.id]) == 1


@pytest.mark.asyncio
async def test_ensure_with_refresh_links_requeues_a_checked_parent_and_skips_deleted_recipes(monkeypatch, queue) -> None:
    parent = _stored_recipe(allergens_complete=True, allergen_status="uncertain")
    _avoiding(monkeypatch, True)

    queued = await allergen_rechecks.ensure_allergen_checks(
        _ensure_session(parent), [parent.id, uuid4(), parent.id], refresh_links=True,
    )

    assert queued == 1
    queue.assert_awaited_once()


@pytest.mark.asyncio
async def test_ensure_also_checks_linked_children_of_a_checked_parent(monkeypatch, queue) -> None:
    child = _stored_recipe()
    parent = _stored_recipe(
        allergens_complete=True, allergen_status="analyzed",
        components=[{"linked_recipe_ids": [str(child.id), None]}],
    )
    child.components = [{"linked_recipe_ids": [str(parent.id)]}]
    _avoiding(monkeypatch, True)

    queued = await allergen_rechecks.ensure_allergen_checks(_ensure_session(parent, child), [parent.id])

    assert queued == 1
    queue.assert_awaited_once()
    assert child.allergen_status == "checking"


@pytest.mark.asyncio
async def test_ensure_for_many_recipes_loads_them_and_resolves_audiences_in_one_batch(monkeypatch, queue) -> None:
    recipes = [_stored_recipe() for _ in range(40)]
    session = _ensure_session(*recipes)
    audience = _avoiding(monkeypatch, True)

    queued = await allergen_rechecks.ensure_allergen_checks(session, [recipe.id for recipe in recipes])

    assert queued == 40
    assert session.scalars.await_count == 1
    audience.assert_awaited_once()
    queue.assert_awaited_once()
    assert queue.await_args.args[1] == [recipe.id for recipe in recipes]


@pytest.mark.asyncio
async def test_household_audience_includes_members_own_unshared_recipes(monkeypatch) -> None:
    shared, own = uuid4(), uuid4()
    monkeypatch.setattr(allergen_rechecks, "household_recipe_ids", AsyncMock(return_value=[shared]))
    session = SimpleNamespace(scalars=AsyncMock(return_value=SimpleNamespace(all=lambda: [own, shared])))

    ids = await allergen_rechecks.household_audience_recipe_ids(session, uuid4())

    assert ids == [shared, own]


@pytest.mark.asyncio
async def test_joining_a_household_that_avoids_something_also_checks_the_joiners_recipes(monkeypatch) -> None:
    household_recipe, own_recipe, user_id, household_id = uuid4(), uuid4(), uuid4(), uuid4()
    ensure = AsyncMock(return_value=2)
    monkeypatch.setattr(allergen_rechecks, "household_recipe_ids", AsyncMock(return_value=[household_recipe]))
    monkeypatch.setattr(allergen_rechecks, "ensure_allergen_checks", ensure)
    session = SimpleNamespace(scalars=AsyncMock(return_value=SimpleNamespace(all=lambda: [own_recipe])))

    monkeypatch.setattr(allergen_rechecks, "_household_avoids", AsyncMock(return_value=True))
    await allergen_rechecks.ensure_after_joining(session, household_id, user_id)
    assert ensure.await_args.args[1] == [household_recipe, own_recipe]

    monkeypatch.setattr(allergen_rechecks, "_household_avoids", AsyncMock(return_value=False))
    await allergen_rechecks.ensure_after_joining(session, household_id, user_id)
    assert ensure.await_args.args[1] == [household_recipe]


def _prefs(personal_allergens):
    return SimpleNamespace(
        week_start_day=1, auto_substitute=False, personal_allergens=personal_allergens, language="en", unit_system="metric",
        recipe_serving_overrides={}, dish_type_tile_overrides={}, shopping_categories=[],
        show_completed_shopping_items=False, analytics_consent=None,
    )


def _preferences_session(existing=None):
    session = MagicMock()
    session.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: existing))
    session.flush = AsyncMock()
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


async def _put_preferences(body, session):
    return await update_route.update_preferences(body=body, user=SimpleNamespace(id=uuid4()), session=session)


@pytest.fixture
def preference_checks(monkeypatch):
    ensure = AsyncMock(return_value=3)
    monkeypatch.setattr(update_route, "ensure_allergen_checks", ensure)
    monkeypatch.setattr(update_route, "user_recipe_ids", AsyncMock(return_value=[uuid4()]))
    return ensure


@pytest.mark.asyncio
async def test_first_personal_allergen_checks_the_users_recipes_and_reports_the_count(preference_checks) -> None:
    existing = _prefs(None)

    out = await _put_preferences(UserPreferencesUpdate(personal_allergens=["milk"]), _preferences_session(existing))

    preference_checks.assert_awaited_once()
    assert out.checks_queued == 3


@pytest.mark.asyncio
@pytest.mark.parametrize("stored, incoming", [(["milk"], ["milk", "eggs"]), (["milk", "eggs"], ["milk"]), (["milk"], []), (None, [])])
async def test_more_removed_or_cleared_personal_allergens_check_nothing(preference_checks, stored, incoming) -> None:
    existing = _prefs(stored)

    out = await _put_preferences(UserPreferencesUpdate(personal_allergens=incoming), _preferences_session(existing))

    preference_checks.assert_not_awaited()
    assert out.checks_queued == 0


@pytest.mark.asyncio
async def test_first_personal_allergen_on_a_new_preferences_row_checks_recipes(preference_checks, monkeypatch) -> None:
    session = _preferences_session()
    monkeypatch.setattr(update_route, "_new_preferences", lambda _user_id: _prefs(None))
    session.refresh = AsyncMock()

    out = await _put_preferences(UserPreferencesUpdate(personal_allergens=["milk"]), session)

    preference_checks.assert_awaited_once()
    assert out.checks_queued == 3


async def _update_household(stored_allergens, incoming, monkeypatch):
    household = SimpleNamespace(name="Home", color="#fff", allergens=stored_allergens)
    session = SimpleNamespace(get=AsyncMock(return_value=household), flush=AsyncMock(), commit=AsyncMock(), refresh=AsyncMock())
    ensure = AsyncMock()
    monkeypatch.setattr(household_update_route, "_require_member", AsyncMock())
    monkeypatch.setattr(household_update_route, "_household_out", AsyncMock())
    monkeypatch.setattr(household_update_route, "household_audience_recipe_ids", AsyncMock(return_value=[uuid4()]))
    monkeypatch.setattr(household_update_route, "ensure_allergen_checks", ensure)

    await household_update_route.update_household(
        uuid4(), household_update_route.HouseholdUpdate(allergens=incoming), SimpleNamespace(id=uuid4()), session,
    )

    return ensure


@pytest.mark.asyncio
async def test_first_household_allergen_checks_the_households_recipes(monkeypatch) -> None:
    ensure = await _update_household(None, ["milk"], monkeypatch)

    ensure.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize("stored, incoming", [(["milk"], ["milk", "eggs"]), (["milk", "eggs"], ["milk"]), (["milk"], [])])
async def test_more_removed_or_cleared_household_allergens_check_nothing(monkeypatch, stored, incoming) -> None:
    ensure = await _update_household(stored, incoming, monkeypatch)

    ensure.assert_not_awaited()


@pytest.mark.asyncio
async def test_joining_with_a_code_evaluates_the_households_recipes(monkeypatch) -> None:
    household = SimpleNamespace(id=uuid4())
    session = MagicMock()
    session.scalar = AsyncMock(return_value=household)
    session.execute = AsyncMock(return_value=SimpleNamespace(scalar_one_or_none=lambda: None))
    session.flush = AsyncMock()
    session.commit = AsyncMock()
    after_joining = AsyncMock()
    monkeypatch.setattr(join_route, "_check_join_rate_limit", Mock())
    monkeypatch.setattr(join_route, "ensure_after_joining", after_joining)
    user = SimpleNamespace(id=uuid4(), active_household_id=None)

    await join_route.join_household(join_route.JoinRequest(code="ABC123"), Mock(), user, session)

    after_joining.assert_awaited_once_with(session, household.id, user.id)
    assert isinstance(session.add.call_args_list[0].args[0], HouseholdMember)


@pytest.mark.asyncio
async def test_accepting_an_invitation_evaluates_the_households_recipes(monkeypatch) -> None:
    user = SimpleNamespace(id=uuid4(), active_household_id=None)
    invitation = SimpleNamespace(invited_user_id=user.id, status=InvitationStatus.PENDING, household_id=uuid4())
    session = MagicMock()
    session.get = AsyncMock(return_value=invitation)
    session.flush = AsyncMock()
    session.commit = AsyncMock()
    after_joining = AsyncMock()
    monkeypatch.setattr(accept_invitation_route, "ensure_after_joining", after_joining)

    await accept_invitation_route.accept_invitation(uuid4(), MagicMock(), user, session)

    after_joining.assert_awaited_once_with(session, invitation.household_id, user.id)


@pytest.mark.asyncio
async def test_sharing_a_recipe_into_a_household_evaluates_that_recipe(monkeypatch) -> None:
    user = SimpleNamespace(id=uuid4(), active_household_id=None)
    household_id = uuid4()
    recipe = SimpleNamespace(id=uuid4(), author_id=user.id)
    session = MagicMock()
    session.get = AsyncMock(return_value=recipe)
    session.execute = AsyncMock(return_value=iter([]))
    session.flush = AsyncMock()
    session.commit = AsyncMock()
    ensure = AsyncMock()
    monkeypatch.setattr(set_households_route, "_user_household_ids", AsyncMock(return_value={household_id}))
    monkeypatch.setattr(set_households_route, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(set_households_route, "delete_orphan_recipes", AsyncMock())
    monkeypatch.setattr(set_households_route, "ensure_allergen_checks", ensure)
    monkeypatch.setattr(set_households_route.broadcaster, "publish", AsyncMock())
    monkeypatch.setattr(set_households_route, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(set_households_route, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(set_households_route, "_build_recipe_out", Mock())

    await set_households_route.set_recipe_households(
        recipe.id, RecipeHouseholdsRequest(household_ids=[household_id]), BackgroundTasks(), user, session,
    )

    ensure.assert_awaited_once_with(session, [recipe.id])


def _extraction_with_allergens(allergens):
    return RecipeExtraction.model_validate({
        "title": "Toast",
        "components": [{"ingredients": [{"qty": "2", "name": "slices wheat bread", "allergens": allergens}]}],
    })


async def _save_import(monkeypatch, settle, allergens):
    monkeypatch.setattr(import_worker, "settle_allergen_status", settle)
    for name in ("_archive_thumbnail", "_link_recipe_to_household", "queue_recipe_embedding"):
        monkeypatch.setattr(import_worker, name, AsyncMock())
    session = SimpleNamespace(
        get=AsyncMock(return_value=SimpleNamespace(auto_substitute=False)), add=Mock(), flush=AsyncMock(),
    )
    result = ImportResult(stage="transcript", recipe=_extraction_with_allergens(allergens), metadata=ImportMetadata())
    return await import_worker._save_recipe(session, SimpleNamespace(user_id=uuid4(), household_id=None), result)


@pytest.mark.asyncio
async def test_import_stores_every_allergen_with_the_check_key(monkeypatch) -> None:
    recipe = await _save_import(monkeypatch, AsyncMock(), ["gluten", "milk"])

    flag = recipe.components[0]["ingredient_flags"][0]
    assert flag["allergens"] == ["gluten", "milk"]
    assert flag["allergen"] == "gluten"
    assert flag["checked_text"] == "wheat bread"


@pytest.fixture
def settle_session(monkeypatch):
    ensure = AsyncMock()
    monkeypatch.setattr(allergen_rechecks, "ensure_allergen_checks", ensure)
    monkeypatch.setattr(allergen_rechecks, "resolved_components_and_status", AsyncMock(side_effect=lambda _s, components, _u: (components, "analyzed")))
    return ensure


def _imported_recipe(allergens):
    flag = _checked_flag("2 slices wheat bread", allergens) if allergens is not None else dict(EMPTY_FLAG)
    return SimpleNamespace(
        id=uuid4(), components=[_component(["2 slices wheat bread"], [flag])], source_url=None,
        allergen_status="analyzed", allergens_complete=False,
    )


@pytest.mark.asyncio
async def test_settle_without_audience_allergens_does_not_check_the_import(monkeypatch, settle_session) -> None:
    monkeypatch.setattr(allergen_rechecks, "recipe_audience_avoids_anything", AsyncMock(return_value=False))
    recipe = _imported_recipe(None)

    await allergen_rechecks.settle_allergen_status(None, recipe)

    assert recipe.allergen_status == "unknown"
    assert recipe.allergens_complete is False
    settle_session.assert_not_awaited()


@pytest.mark.asyncio
async def test_settle_with_inline_results_marks_the_recipe_complete(monkeypatch, settle_session) -> None:
    monkeypatch.setattr(allergen_rechecks, "recipe_audience_avoids_anything", AsyncMock(return_value=True))
    recipe = _imported_recipe(["gluten"])

    await allergen_rechecks.settle_allergen_status(None, recipe)

    assert recipe.allergens_complete is True
    assert recipe.allergen_status == "analyzed"
    settle_session.assert_not_awaited()


@pytest.mark.asyncio
async def test_settle_after_a_failed_inline_check_queues_the_recipe(monkeypatch, settle_session) -> None:
    monkeypatch.setattr(allergen_rechecks, "recipe_audience_avoids_anything", AsyncMock(return_value=True))
    recipe = _imported_recipe(None)

    await allergen_rechecks.settle_allergen_status(None, recipe)

    assert recipe.allergens_complete is False
    settle_session.assert_awaited_once()
    assert settle_session.await_args.args[1] == [recipe.id]


@pytest.mark.asyncio
async def test_import_audience_covers_author_household_and_parent(monkeypatch) -> None:
    parent = SimpleNamespace(id=uuid4())
    session = SimpleNamespace(get=AsyncMock(side_effect=lambda model, _id: parent if model.__name__ == "Recipe" else SimpleNamespace(
        auto_substitute=True, personal_allergens=["milk"], allergens=["eggs"],
    )))
    monkeypatch.setattr(allergen_rechecks, "_audience_avoids", AsyncMock(return_value=False))
    parent_audience = AsyncMock(return_value=True)
    monkeypatch.setattr(allergen_rechecks, "recipe_audience_avoids_anything", parent_audience)

    audience = await allergen_rechecks.import_audience(session, uuid4(), uuid4(), parent.id)

    assert audience == ImportAudience(True, frozenset({"milk", "eggs"}), True)
    parent_audience.assert_awaited_once_with(session, parent)


def _worker_sessions(monkeypatch, recipe, job):
    read = SimpleNamespace(get=AsyncMock(return_value=recipe))
    write = SimpleNamespace(get=AsyncMock(return_value=recipe), scalar=AsyncMock(return_value=job), commit=AsyncMock())
    failure = SimpleNamespace(get=AsyncMock(return_value=recipe), scalar=AsyncMock(return_value=job), commit=AsyncMock())
    contexts = []
    for session in (read, write, failure):
        context = MagicMock()
        context.__aenter__ = AsyncMock(return_value=session)
        context.__aexit__ = AsyncMock(return_value=False)
        contexts.append(context)
    monkeypatch.setattr(allergen_rechecks, "async_session_maker", Mock(side_effect=contexts))
    publish = AsyncMock()
    monkeypatch.setattr(allergen_rechecks, "_publish_recipe_changed", publish)
    monkeypatch.setattr(allergen_rechecks, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(linked_recipes, "parent_recipe_ids", AsyncMock(return_value=[]))
    monkeypatch.setattr(
        linked_recipes, "resolve_linked_allergens", AsyncMock(side_effect=lambda _s, components, _u=None: (components, "analyzed")),
    )
    return publish


def _job(**fields):
    return SimpleNamespace(revision=1, attempts=0, status="running", next_attempt_at=None, last_error=None, **fields)


def _flags(*lists):
    return [gemini._IngredientFlag(allergens=allergens) for allergens in lists]


@pytest.mark.asyncio
async def test_worker_sends_only_stale_lines_and_keeps_current_flags(monkeypatch) -> None:
    components = [_component(
        ["1 cup milk", "2 slices wheat bread"],
        [_checked_flag("1 cup milk", ["milk", "lactose"]), dict(EMPTY_FLAG)],
    )]
    recipe = SimpleNamespace(author_id=None, components=components, allergen_status="checking", allergens_complete=False, source_url=None)
    job = _job()
    publish = _worker_sessions(monkeypatch, recipe, job)
    analyze = AsyncMock(return_value=_flags(["gluten"]))
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", analyze)

    await allergen_rechecks._process(uuid4(), 1)

    analyze.assert_awaited_once_with(["2 slices wheat bread"])
    flags = recipe.components[0]["ingredient_flags"]
    assert flags[0]["allergens"] == ["milk", "lactose"]
    assert flags[1]["allergens"] == ["gluten"]
    assert flags[1]["checked_text"] == "wheat bread"
    assert recipe.allergens_complete is True
    assert recipe.allergen_status == "analyzed"
    assert job.status == "succeeded"
    publish.assert_awaited_once()


@pytest.mark.asyncio
async def test_worker_makes_no_gemini_call_when_every_line_is_current(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None, components=[_component(["1 cup milk"])], allergen_status="unknown", allergens_complete=True, source_url=None)
    _worker_sessions(monkeypatch, recipe, _job())
    analyze = AsyncMock()
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", analyze)

    await allergen_rechecks._process(uuid4(), 1)

    analyze.assert_not_awaited()
    assert recipe.allergen_status == "analyzed"


@pytest.mark.asyncio
async def test_worker_keeps_results_when_a_newer_request_arrived_mid_check(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None, components=[_component(["1 cup milk"], [dict(EMPTY_FLAG)])], allergen_status="checking", allergens_complete=False, source_url=None)
    job = _job()
    job.revision = 2
    publish = _worker_sessions(monkeypatch, recipe, job)
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", AsyncMock(return_value=_flags(["milk"])))

    await allergen_rechecks._process(uuid4(), 1)

    assert recipe.components[0]["ingredient_flags"][0]["allergens"] == ["milk"]
    assert job.status == "succeeded"
    publish.assert_awaited_once()


@pytest.mark.asyncio
async def test_worker_skips_a_line_edited_while_the_check_ran_and_requeues(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None,
        components=[_component(["1 cup milk", "1 egg"], [dict(EMPTY_FLAG), dict(EMPTY_FLAG)])],
        allergen_status="checking", allergens_complete=False, source_url=None,
    )
    job = _job()
    _worker_sessions(monkeypatch, recipe, job)

    async def analyze(_lines):
        recipe.components = [_component(["1 cup oat milk", "1 egg"], [dict(EMPTY_FLAG), dict(EMPTY_FLAG)])]
        return _flags(["milk"], ["eggs"])

    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", analyze)

    await allergen_rechecks._process(uuid4(), 1)

    flags = recipe.components[0]["ingredient_flags"]
    assert flags[0]["allergens"] is None
    assert flags[1]["allergens"] == ["eggs"]
    assert recipe.allergens_complete is False
    assert recipe.allergen_status == "checking"
    assert job.status == "pending"


@pytest.mark.asyncio
async def test_worker_ignores_an_amount_only_edit_made_while_the_check_ran(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None,
        components=[_component(["1 cup milk"], [dict(EMPTY_FLAG)])],
        allergen_status="checking", allergens_complete=False, source_url=None,
    )
    job = _job()
    _worker_sessions(monkeypatch, recipe, job)

    async def analyze(_lines):
        recipe.components = [_component(["3 cups milk"], [dict(EMPTY_FLAG)])]
        return _flags(["milk"])

    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", analyze)

    await allergen_rechecks._process(uuid4(), 1)

    assert recipe.components[0]["ingredient_flags"][0]["allergens"] == ["milk"]
    assert job.status == "succeeded"


@pytest.mark.asyncio
@pytest.mark.parametrize("attempts, delay", [(0, timedelta(seconds=30)), (1, timedelta(minutes=2))])
async def test_worker_retries_a_failed_check_with_backoff(monkeypatch, attempts, delay) -> None:
    recipe = SimpleNamespace(author_id=None, components=[_component(["1 cup milk"], [dict(EMPTY_FLAG)])], allergen_status="checking", allergens_complete=False, source_url=None)
    job = _job()
    job.attempts = attempts
    publish = _worker_sessions(monkeypatch, recipe, job)
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", AsyncMock(side_effect=RuntimeError("boom")))
    monkeypatch.setattr(allergen_rechecks, "report_service_failure", Mock())
    before = datetime.utcnow()

    await allergen_rechecks._process(uuid4(), 1)

    assert job.status == "pending"
    assert job.attempts == attempts + 1
    assert before + delay <= job.next_attempt_at <= datetime.utcnow() + delay
    assert recipe.allergen_status == "checking"
    publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_worker_marks_the_recipe_uncertain_after_the_third_failure(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None, components=[_component(["1 cup milk"], [dict(EMPTY_FLAG)])], allergen_status="checking", allergens_complete=False, source_url=None)
    job = _job()
    job.attempts = allergen_rechecks.MAX_ATTEMPTS - 1
    publish = _worker_sessions(monkeypatch, recipe, job)
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", AsyncMock(side_effect=RuntimeError("boom")))
    monkeypatch.setattr(allergen_rechecks, "report_service_failure", Mock())

    await allergen_rechecks._process(uuid4(), 1)

    assert job.status == "failed"
    assert recipe.allergen_status == "uncertain"
    publish.assert_awaited_once()


@pytest.mark.asyncio
async def test_worker_propagates_a_changed_summary_to_parents(monkeypatch) -> None:
    recipe = SimpleNamespace(author_id=None, components=[_component(["1 cup milk"], [dict(EMPTY_FLAG)])], allergen_status="analyzed", allergens_complete=False, source_url=None)
    _worker_sessions(monkeypatch, recipe, _job())
    parent_id = uuid4()
    monkeypatch.setattr(linked_recipes, "parent_recipe_ids", AsyncMock(return_value=[parent_id]))
    monkeypatch.setattr(allergen_rechecks.gemini_svc, "analyze_allergens", AsyncMock(return_value=_flags(["milk"])))

    await allergen_rechecks._process(uuid4(), 1)

    allergen_rechecks.ensure_allergen_checks.assert_awaited_once()
    assert allergen_rechecks.ensure_allergen_checks.await_args.args[1] == [parent_id]


@pytest.mark.asyncio
async def test_enqueue_resets_attempts_and_backoff() -> None:
    session = SimpleNamespace(execute=AsyncMock())

    await allergen_rechecks.enqueue_recipe_allergen_checks(session, [uuid4(), uuid4()])

    statement = str(session.execute.await_args.args[0].compile())
    assert "attempts" in statement and "next_attempt_at" in statement and "revision" in statement


def _stored_component(lines, flags):
    return {"ingredients": lines, "ingredient_flags": flags}


def test_amount_or_unit_edit_keeps_the_flag() -> None:
    stored = _stored_component(["1 cup milk"], [_checked_flag("1 cup milk", ["milk", "lactose"])])

    merged = _merge_ingredient_flags(stored, _save_component(["2 tbsp milk"]))

    assert merged == [stored["ingredient_flags"][0]]


def test_name_change_and_new_lines_start_unchecked_and_deleted_lines_vanish() -> None:
    stored = _stored_component(
        ["1 cup milk", "2 eggs", "1 tbsp honey"],
        [_checked_flag("1 cup milk", ["milk"]), _checked_flag("2 eggs", ["eggs"]), _checked_flag("1 tbsp honey", [])],
    )

    merged = _merge_ingredient_flags(stored, _save_component(["1 cup oat milk", "2 eggs", "1 pinch salt"]))

    assert merged[0] == EMPTY_FLAG
    assert merged[1]["allergens"] == ["eggs"]
    assert merged[2] == EMPTY_FLAG
    assert len(merged) == 3


def test_a_moved_line_keeps_its_flag_and_each_stored_flag_is_used_once() -> None:
    stored = _stored_component(
        ["1 cup milk", "2 tbsp milk"],
        [_checked_flag("1 cup milk", ["milk"]), _checked_flag("2 tbsp milk", ["milk"], substitute="oat drink")],
    )

    merged = _merge_ingredient_flags(stored, _save_component(["3 tbsp milk", "1 cup milk", "5 ml milk"]))

    assert [flag["allergens"] for flag in merged] == [["milk"], ["milk"], None]
    assert merged[0]["substitute"] is None
    assert merged[1]["substitute"] == "oat drink"


def test_a_line_moved_between_components_keeps_its_flag_preferring_its_own_component() -> None:
    first = _stored_component(["1 cup milk"], [_checked_flag("1 cup milk", ["milk"], substitute="first")])
    second = _stored_component(["1 cup milk"], [_checked_flag("1 cup milk", ["milk"], substitute="second")])
    components = [_save_component(["2 cups milk"]), _save_component(["1 cup milk", "1 cup milk"])]
    pool = _StoredFlags([first, second])
    pool.keep_unchanged_lines([first, second], components)

    moved = _merge_ingredient_flags(second, components[1], pool, 1)
    stolen = _merge_ingredient_flags(first, components[0], pool, 0)

    assert [flag["substitute"] for flag in moved] == ["second", "first"]
    assert stolen[0] == EMPTY_FLAG


def test_unchanged_lines_are_not_stolen_by_edited_lines() -> None:
    stored = _stored_component(["1 cup milk", "2 cups milk"], [_checked_flag("1 cup milk", ["milk"], substitute="a"), _checked_flag("2 cups milk", ["milk"], substitute="b")])

    merged = _merge_ingredient_flags(stored, _save_component(["9 cups milk", "2 cups milk"]))

    assert [flag["substitute"] for flag in merged] == ["a", "b"]


def test_an_applied_substitution_keeps_the_known_allergens_of_the_original() -> None:
    stored = _stored_component(["100 g peanut butter"], [_checked_flag("100 g peanut butter", ["peanuts"])])
    incoming = [{"substitute": "60 g tahini", "substitute_applied": True, "original_display": "100 g peanut butter"}]

    merged = _merge_ingredient_flags(stored, _save_component(["60 g tahini"], incoming))

    assert merged[0]["substitute_applied"] is True
    assert merged[0]["allergens"] == ["peanuts"]
    assert merged[0]["checked_text"] == "peanut butter"


def test_an_applied_substitution_with_an_unknown_original_is_unchecked() -> None:
    incoming = [{"substitute": "60 g tahini", "substitute_applied": True, "original_display": "100 g peanut butter",
                 "allergens": ["peanuts"], "checked_text": "peanut butter"}]

    merged = _merge_ingredient_flags(_stored_component([], []), _save_component(["60 g tahini"], incoming))

    assert merged[0]["allergens"] is None
    assert merged[0]["checked_text"] is None


def test_legacy_flags_without_check_keys_are_matched_by_their_line_text() -> None:
    stored = _stored_component(["1 cup milk"], [{"allergen": "milk", "substitute": "oat drink", "substitute_applied": False}])

    merged = _merge_ingredient_flags(stored, _save_component(["2 cups milk", "1 egg"]))

    assert merged[0]["substitute"] == "oat drink"
    assert merged[0].get("allergens") is None
    assert merged[1] == EMPTY_FLAG


@pytest.fixture
def update_environment(monkeypatch):
    async def noop(*_args, **_kwargs):
        pass

    ensure = AsyncMock()
    monkeypatch.setattr(recipe_update_route, "ensure_allergen_checks", ensure)
    monkeypatch.setattr(recipe_update_route, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(recipe_update_route, "queue_recipe_embedding", noop)
    monkeypatch.setattr(recipe_update_route, "sanitize_recipe", lambda _recipe: None)
    monkeypatch.setattr(recipe_update_route.broadcaster, "publish", noop)
    monkeypatch.setattr(recipe_update_route, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(recipe_update_route, "_build_recipe_out", lambda recipe, **_kwargs: recipe)
    return ensure


class _UpdateSession:
    def __init__(self, recipe) -> None:
        self.recipe = recipe
        self.flush = AsyncMock()
        self.commit = AsyncMock()
        self.refresh = AsyncMock()

    async def execute(self, _statement):
        return SimpleNamespace(scalar_one_or_none=lambda: self.recipe)


def _stored_milk_recipe():
    return SimpleNamespace(
        id=uuid4(), edit_version=1, nutrition_provenance={}, total_time_minutes=None, issue_codes=[],
        thumbnail_url=None, source_url=None, kcal_per_serving=None, protein_per_serving=None,
        fat_per_serving=None, carbs_per_serving=None, allergen_status="analyzed", allergens_complete=True,
        components=[{
            "name": "", "yield_note": "", "ingredients": ["1 cup milk", "2 eggs"], "steps": ["Mix"],
            "ingredient_flags": [_checked_flag("1 cup milk", ["milk"]), _checked_flag("2 eggs", ["eggs"])],
        }],
    )


async def _save_with_ingredients(recipe, ingredients):
    body = RecipeSaveRequest(title="Soup", components=[SaveComponent.model_validate({
        "name": "", "yield_note": "", "ingredients": ingredients, "steps": ["Mix"],
    })])
    user = SimpleNamespace(id=uuid4(), nickname="a", email="a@example.com", active_household_id=None)
    return await recipe_update_route.update_recipe(recipe.id, body, None, user, _UpdateSession(recipe), uuid4())


@pytest.mark.asyncio
async def test_editing_only_an_amount_keeps_flags_and_status(update_environment) -> None:
    recipe = _stored_milk_recipe()

    await _save_with_ingredients(recipe, ["3 cups milk", "2 eggs"])

    assert [flag["allergens"] for flag in recipe.components[0]["ingredient_flags"]] == [["milk"], ["eggs"]]
    assert recipe.allergens_complete is True
    assert recipe.allergen_status == "analyzed"
    update_environment.assert_awaited_once()


@pytest.mark.asyncio
async def test_editing_a_name_clears_only_that_line_and_marks_the_recipe_unchecked(update_environment) -> None:
    recipe = _stored_milk_recipe()

    await _save_with_ingredients(recipe, ["1 cup oat milk", "2 eggs"])

    flags = recipe.components[0]["ingredient_flags"]
    assert flags[0]["allergens"] is None
    assert flags[1]["allergens"] == ["eggs"]
    assert recipe.allergens_complete is False
    assert recipe.allergen_status == "unknown"
    assert [line[1] for line in stale_lines(recipe.components)] == [0]
    update_environment.assert_awaited_once()


@pytest.mark.asyncio
async def test_adding_a_line_queues_only_that_line(update_environment) -> None:
    recipe = _stored_milk_recipe()

    await _save_with_ingredients(recipe, ["1 cup milk", "2 eggs", "1 tbsp butter"])

    assert [line[1] for line in stale_lines(recipe.components)] == [2]
    assert recipe.allergens_complete is False


@pytest.mark.asyncio
async def test_deleting_a_line_leaves_the_recipe_complete(update_environment) -> None:
    recipe = _stored_milk_recipe()

    await _save_with_ingredients(recipe, ["2 eggs"])

    assert recipe.components[0]["ingredient_flags"][0]["allergens"] == ["eggs"]
    assert recipe.allergens_complete is True
    assert recipe.allergen_status == "analyzed"


def test_viewer_sees_the_first_stored_allergen_they_avoid() -> None:
    components = [{"ingredient_flags": [
        {"allergen": "gluten", "allergens": ["gluten", "milk"]},
        {"allergen": "gluten", "allergens": ["gluten"]},
        {"allergen": "fish", "allergens": None},
        None,
    ]}, {"ingredient_flags": []}]

    milk = viewer_components(components, {"milk", "eggs"})
    nothing = viewer_components(components, set())

    assert [flag and flag["allergen"] for flag in milk[0]["ingredient_flags"]] == ["milk", None, "fish", None]
    assert [flag and flag["allergen"] for flag in nothing[0]["ingredient_flags"]] == [None, None, "fish", None]
    assert components[0]["ingredient_flags"][0]["allergen"] == "gluten"
    assert milk[1] == components[1]


def test_recipe_out_serialises_the_legacy_allergen_per_viewer() -> None:
    recipe = SimpleNamespace(
        id=uuid4(), title="Toast", servings=None, total_time_minutes=None, kcal_per_serving=None, thumbnail_url=None,
        creator_handle=None, source_url=None, components=[{"ingredient_flags": [{"allergen": "gluten", "allergens": ["gluten", "milk"]}]}],
        created_at=datetime(2026, 1, 1), updated_at=datetime(2026, 1, 1), author=None, author_id=None,
    )

    for_milk = _build_recipe_out(recipe, viewer_allergens=frozenset({"milk"}))
    for_gluten = _build_recipe_out(recipe, viewer_allergens=frozenset({"gluten", "milk"}))
    unfiltered = _build_recipe_out(recipe)

    assert for_milk.components[0]["ingredient_flags"][0]["allergen"] == "milk"
    assert for_gluten.components[0]["ingredient_flags"][0]["allergen"] == "gluten"
    assert unfiltered.components[0]["ingredient_flags"][0]["allergen"] == "gluten"


def test_recipe_allergens_read_the_lists_and_fall_back_to_the_legacy_field() -> None:
    components = [{"ingredient_flags": [
        {"allergen": "gluten", "allergens": ["gluten", "milk"]},
        {"allergen": "fish", "allergens": None},
        {"allergen": "soybeans", "allergens": [], "linked_allergens": None},
        {"allergens": ["eggs"], "linked_allergens": ["sesame"]},
        {"allergens": ["peanuts"], "substitute_applied": True},
    ]}]

    assert linked_recipes.recipe_allergens(components) == ["fish", "gluten", "milk", "sesame"]


@pytest.mark.asyncio
@pytest.mark.parametrize("child_status", ["checking", "uncertain", "unknown"])
async def test_a_linked_recipe_that_is_not_analysed_leaves_the_parent_uncertain(child_status) -> None:
    child = SimpleNamespace(id=uuid4(), allergen_status=child_status, components=[])
    session = SimpleNamespace(scalars=AsyncMock(return_value=SimpleNamespace(all=lambda: [child])))
    component = {
        "ingredients": ["sauce"], "ingredient_links": ["https://a.test/x"], "linked_recipe_ids": [str(child.id)],
        "ingredient_link_kinds": ["recipe"], "ingredient_flags": [dict(EMPTY_FLAG)],
    }

    resolved, status = await linked_recipes.resolve_linked_allergens(session, [component])

    assert status == "uncertain"
    assert resolved[0]["ingredient_flags"][0]["linked_allergens"] is None


def test_the_components_serializer_stores_the_unchecked_state_without_allergens() -> None:
    components = serialize_components(_extraction_with_allergens(None), False)

    flag = components[0]["ingredient_flags"][0]
    assert flag["allergens"] is None
    assert flag["checked_text"] is None


class _CacheSession:
    def __init__(self, cached=None) -> None:
        self.get = AsyncMock(return_value=cached)
        self.execute = AsyncMock()


@pytest.mark.asyncio
async def test_substitute_cache_miss_asks_gemini_once_and_stores_the_answer(monkeypatch) -> None:
    suggest = AsyncMock(return_value="¼ cup oat drink")
    monkeypatch.setattr(allergen_substitutes.gemini_svc, "suggest_allergen_substitute", suggest)
    session = _CacheSession()

    substitute = await allergen_substitutes.get_substitute(session, "1  cup Milk", ["milk", "eggs", "milk"])

    assert substitute == "¼ cup oat drink"
    suggest.assert_awaited_once_with("1  cup Milk", ["eggs", "milk"])
    session.get.assert_awaited_once_with(AllergenSubstituteCache, ("1 cup milk", "eggs,milk"))
    stored = session.execute.await_args.args[0].compile().params
    assert (stored["line_key"], stored["avoid_key"], stored["substitute"]) == ("1 cup milk", "eggs,milk", "¼ cup oat drink")


@pytest.mark.asyncio
async def test_substitute_cache_hit_skips_gemini(monkeypatch) -> None:
    suggest = AsyncMock()
    monkeypatch.setattr(allergen_substitutes.gemini_svc, "suggest_allergen_substitute", suggest)
    session = _CacheSession(SimpleNamespace(substitute="cached"))

    assert await allergen_substitutes.get_substitute(session, "1 cup milk", ["milk"]) == "cached"

    suggest.assert_not_awaited()
    session.execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_missing_substitute_is_not_cached(monkeypatch) -> None:
    monkeypatch.setattr(allergen_substitutes.gemini_svc, "suggest_allergen_substitute", AsyncMock(return_value=None))
    session = _CacheSession()

    assert await allergen_substitutes.get_substitute(session, "1 cup milk", ["milk"]) is None

    session.execute.assert_not_awaited()


def _auto_extraction():
    return RecipeExtraction.model_validate({"title": "Mix", "components": [{"ingredients": [
        {"qty": "1", "unit": "cup", "name": "milk", "allergens": ["milk", "lactose"]},
        {"qty": "2", "name": "eggs", "allergens": ["eggs"]},
        {"name": "salt", "allergens": []},
        {"name": "water"},
    ]}]})


@pytest.fixture
def substitute_sessions(monkeypatch):
    session = SimpleNamespace(commit=AsyncMock())
    context = MagicMock()
    context.__aenter__ = AsyncMock(return_value=session)
    context.__aexit__ = AsyncMock(return_value=False)
    monkeypatch.setattr(allergen_substitutes, "async_session_maker", Mock(return_value=context))
    monkeypatch.setattr(allergen_substitutes, "report_service_failure", Mock())


@pytest.mark.asyncio
async def test_auto_substitute_only_swaps_lines_that_hit_the_active_set(monkeypatch, substitute_sessions) -> None:
    get = AsyncMock(return_value="¼ cup oat drink")
    monkeypatch.setattr(allergen_substitutes, "get_substitute", get)
    extraction = _auto_extraction()

    applied = await allergen_substitutes.apply_auto_substitutes(extraction, frozenset({"milk", "peanuts"}))

    assert applied == 1
    assert get.await_args.args[1:] == ("1 cup milk", ["milk"])
    assert [item.substitute for item in extraction.components[0].ingredients] == ["¼ cup oat drink", None, None, None]


@pytest.mark.asyncio
async def test_auto_substitute_failure_leaves_the_line_unswapped(monkeypatch, substitute_sessions) -> None:
    monkeypatch.setattr(allergen_substitutes, "get_substitute", AsyncMock(side_effect=[RuntimeError("boom"), "tamari"]))
    extraction = _auto_extraction()

    applied = await allergen_substitutes.apply_auto_substitutes(extraction, frozenset({"milk", "eggs"}))

    assert applied == 1
    assert [item.substitute for item in extraction.components[0].ingredients] == [None, "tamari", None, None]


@pytest.mark.asyncio
async def test_enrichment_auto_substitutes_for_the_importer_and_reports_the_swaps(monkeypatch) -> None:
    extraction = _auto_extraction()
    monkeypatch.setattr(import_worker.gemini_svc, "enrich_v2_recipe", AsyncMock(return_value=extraction))
    apply = AsyncMock(return_value=1)
    monkeypatch.setattr(import_worker, "apply_auto_substitutes", apply)
    active = frozenset({"milk"})

    await import_worker._enrich_v2(object(), ImportAudience(True, active, True), gemini.UsageTracker())
    apply.assert_awaited_once_with(extraction, active)

    apply.reset_mock()
    await import_worker._enrich_v2(object(), ImportAudience(True, active, False), gemini.UsageTracker())
    apply.assert_not_awaited()


def test_auto_substituted_count_counts_applied_flags() -> None:
    components = [{"ingredient_flags": [{"substitute_applied": True}, {"substitute_applied": False}, None]}]

    assert import_worker._auto_substituted_count(components) == 1


def _substitute_recipe():
    return SimpleNamespace(
        id=uuid4(), components=[{"ingredients": ["1 cup milk"], "ingredient_flags": [dict(EMPTY_FLAG)]}],
    )


async def _request_substitute(monkeypatch, body, recipe, suggestion=None):
    session = SimpleNamespace(scalar=AsyncMock(return_value=recipe), commit=AsyncMock())
    get = AsyncMock(side_effect=suggestion) if isinstance(suggestion, Exception) else AsyncMock(return_value=suggestion)
    monkeypatch.setattr(substitutes_route.allergen_substitutes, "get_substitute", get)
    monkeypatch.setattr(substitutes_route, "report_service_failure", Mock())
    response = await substitutes_route.suggest_substitute(uuid4(), body, SimpleNamespace(id=uuid4()), session, uuid4())
    return response, get


@pytest.mark.asyncio
async def test_substitute_endpoint_returns_the_suggestion_for_the_stored_line(monkeypatch) -> None:
    response, get = await _request_substitute(
        monkeypatch, SubstituteRequest(component=0, line=0, avoid=["milk"]), _substitute_recipe(), "¼ cup oat drink",
    )

    assert response.substitute == "¼ cup oat drink"
    assert get.await_args.args[1:] == ("1 cup milk", ["milk"])


@pytest.mark.asyncio
async def test_substitute_endpoint_asks_for_the_original_of_an_applied_swap(monkeypatch) -> None:
    recipe = SimpleNamespace(id=uuid4(), components=[{
        "ingredients": ["60 g tahini"],
        "ingredient_flags": [{**EMPTY_FLAG, "substitute_applied": True, "original_display": "100 g peanut butter"}],
    }])

    _, get = await _request_substitute(monkeypatch, SubstituteRequest(component=0, line=0, avoid=["peanuts"]), recipe, "x")

    assert get.await_args.args[1] == "100 g peanut butter"


@pytest.mark.asyncio
async def test_substitute_endpoint_rejects_unknown_allergens(monkeypatch) -> None:
    with pytest.raises(HTTPException) as error:
        await _request_substitute(monkeypatch, SubstituteRequest(component=0, line=0, avoid=["milk", "bogus"]), _substitute_recipe())

    assert error.value.status_code == 422


@pytest.mark.asyncio
@pytest.mark.parametrize("recipe, component, line", [(None, 0, 0), ("recipe", 1, 0), ("recipe", 0, 5)])
async def test_substitute_endpoint_404s_for_inaccessible_recipes_and_missing_lines(monkeypatch, recipe, component, line) -> None:
    stored = _substitute_recipe() if recipe else None

    with pytest.raises(HTTPException) as error:
        await _request_substitute(monkeypatch, SubstituteRequest(component=component, line=line, avoid=["milk"]), stored)

    assert error.value.status_code == 404


@pytest.mark.asyncio
async def test_substitute_endpoint_maps_failures_and_empty_answers(monkeypatch) -> None:
    body = SubstituteRequest(component=0, line=0, avoid=["milk"])

    with pytest.raises(HTTPException) as failed:
        await _request_substitute(monkeypatch, body, _substitute_recipe(), RuntimeError("boom"))
    with pytest.raises(HTTPException) as empty:
        await _request_substitute(monkeypatch, body, _substitute_recipe(), None)

    assert (failed.value.status_code, empty.value.status_code) == (502, 404)


def test_substitute_request_requires_at_least_one_allergen() -> None:
    with pytest.raises(ValueError):
        SubstituteRequest(component=0, line=0, avoid=[])
