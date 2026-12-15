from fastapi import BackgroundTasks
import uuid
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from pydantic import ValidationError

from api.models import PublicRecipeOut, Recipe, RecipeOut, RecipeSaveRequest
from api.routes.public_recipes import add_to_library
from api.routes.households import common as households_common
from api.routes.recipes import save, update
from api.taxonomy import RecipeTaxonomy


def _recipe(**overrides) -> Recipe:
    values = dict(
        id=uuid.uuid4(), title="Soup", edit_version=1, components=[], issue_codes=[], nutrition_provenance={},
        total_time_provenance={"status": "unknown"}, nutrition_status="unknown", allergen_status="unknown",
        created_at=datetime(2026, 1, 1), updated_at=datetime(2026, 1, 1), taxonomy_user_edited=False,
        taxonomy_version=0, dish_type=None, meal=[], diet=[], protein=[], carb=[], cuisine=[], method=[],
    )
    values.update(overrides)
    return Recipe(**values)


async def _refresh_new_recipe(recipe: Recipe) -> None:
    recipe.id = uuid.uuid4()
    recipe.created_at = recipe.updated_at = datetime(2026, 1, 1)
    recipe.edit_version = 1
    recipe.issue_codes = recipe.issue_codes or []
    recipe.nutrition_provenance = recipe.nutrition_provenance or {}
    recipe.total_time_provenance = recipe.total_time_provenance or {"status": "unknown"}
    recipe.nutrition_status = recipe.nutrition_status or "unknown"
    recipe.allergen_status = recipe.allergen_status or "unknown"


class FakeResult:
    def __init__(self, value):
        self.value = value

    def scalar_one_or_none(self):
        return self.value


class FakeSession:
    def __init__(self, recipe=None):
        self.recipe = recipe
        self.added: list = []

    def add(self, obj):
        self.added.append(obj)

    async def execute(self, _statement):
        return FakeResult(self.recipe)

    async def flush(self):
        pass

    async def commit(self):
        pass

    async def refresh(self, _recipe):
        pass


@pytest.fixture
def patched_routes(monkeypatch):
    noop = AsyncMock()
    for module in (save, update):
        monkeypatch.setattr(module, "ensure_allergen_checks", noop)
        monkeypatch.setattr(module, "_viewer_allergens", noop)
        monkeypatch.setattr(module, "queue_recipe_embedding", noop)
    monkeypatch.setattr(save, "_link_recipe_to_household", noop)
    monkeypatch.setattr(update, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(save.broadcaster, "publish", noop)


def _body(**overrides) -> RecipeSaveRequest:
    return RecipeSaveRequest(title="Soup", components=[], **overrides)


async def _put(recipe: Recipe, body: RecipeSaveRequest) -> RecipeOut:
    user = SimpleNamespace(id=uuid.uuid4(), nickname="a", email="a@example.com")
    return await update.update_recipe(recipe.id, body, "phone", user, FakeSession(recipe), uuid.uuid4())


@pytest.mark.asyncio
async def test_put_round_trips_normalized_taxonomy_and_marks_user_edited(patched_routes) -> None:
    recipe = _recipe()

    out = await _put(recipe, _body(taxonomy=RecipeTaxonomy(dish_type="breakfast", diet=["vegan"], cuisine=["thai"])))

    assert recipe.taxonomy_user_edited is True
    assert out.taxonomy.dish_type == "breakfast"
    assert out.taxonomy.meal == ["breakfast"]
    assert out.taxonomy.diet == ["vegetarian", "vegan", "dairy-free"]
    assert out.taxonomy.cuisine == ["thai"]


@pytest.mark.asyncio
async def test_put_without_taxonomy_leaves_it_unchanged(patched_routes) -> None:
    recipe = _recipe(dish_type="soup", diet=["vegetarian"])

    out = await _put(recipe, _body())

    assert recipe.taxonomy_user_edited is False
    assert out.taxonomy.dish_type == "soup"
    assert out.taxonomy.diet == ["vegetarian"]


@pytest.mark.asyncio
async def test_put_with_empty_taxonomy_clears_it(patched_routes) -> None:
    recipe = _recipe(dish_type="soup", diet=["vegetarian"])

    out = await _put(recipe, _body(taxonomy=RecipeTaxonomy()))

    assert recipe.taxonomy_user_edited is True
    assert out.taxonomy == RecipeTaxonomy()


@pytest.mark.asyncio
async def test_post_creates_recipe_with_taxonomy(patched_routes) -> None:
    session = FakeSession()
    user = SimpleNamespace(id=uuid.uuid4())

    session.refresh = _refresh_new_recipe

    background = BackgroundTasks()
    await save.save_recipe(_body(taxonomy=RecipeTaxonomy(dish_type="soup")), background, user, session, uuid.uuid4())
    assert len(background.tasks) == 1
    assert background.tasks[0].func is save.push_svc.notify_household_recipe_added_in_background

    assert session.added[0].dish_type == "soup"
    assert session.added[0].taxonomy_user_edited is True


def test_bad_slug_in_save_body_is_rejected() -> None:
    with pytest.raises(ValidationError):
        RecipeSaveRequest.model_validate({"title": "Soup", "components": [], "taxonomy": {"diet": ["paleo"]}})


def test_legacy_tag_ids_are_ignored_by_save_body() -> None:
    body = RecipeSaveRequest.model_validate({"title": "Soup", "components": [], "tag_ids": [str(uuid.uuid4())]})

    assert body.taxonomy is None
    assert not hasattr(body, "tag_ids")


def test_recipe_out_exposes_taxonomy_and_empty_legacy_tags() -> None:
    out = RecipeOut.model_validate(_recipe(dish_type="soup", diet=["vegan"]))

    assert out.tags == []
    assert out.model_dump(mode="json")["taxonomy"] == {
        "dish_type": "soup", "meal": [], "diet": ["vegan"], "protein": [], "carb": [], "cuisine": [], "method": [],
    }


def test_public_recipe_out_has_taxonomy_and_no_tags() -> None:
    fields = PublicRecipeOut.model_fields

    assert "taxonomy" in fields
    assert "tags" not in fields


@pytest.mark.asyncio
async def test_save_from_share_copies_taxonomy_and_resets_user_edited(monkeypatch) -> None:
    source = _recipe(
        title="Shared", dish_type="dessert", meal=["dinner"], diet=["vegan"], protein=["eggs"], carb=["bread"],
        cuisine=["french"], method=["baked"], taxonomy_version=1, taxonomy_user_edited=True,
        components=[], nutrition_provenance={}, total_time_provenance={}, servings=2,
    )
    session = FakeSession()
    session.get = AsyncMock(return_value=None)

    session.refresh = _refresh_new_recipe
    share = SimpleNamespace(id=uuid.uuid4())
    monkeypatch.setattr(add_to_library, "_active_share", AsyncMock(return_value=(share, source)))
    monkeypatch.setattr(add_to_library, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(add_to_library, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(add_to_library, "active_allergens_for", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(add_to_library, "queue_recipe_embedding", AsyncMock())
    monkeypatch.setattr(add_to_library, "_get_household_ids_map", AsyncMock(return_value={}))
    session.scalar = AsyncMock(side_effect=[None, SimpleNamespace(role="member")])
    body = SimpleNamespace(household_id=uuid.uuid4())
    user = SimpleNamespace(id=uuid.uuid4())

    await add_to_library.add_public_recipe_to_library("token", body, user, session)

    copy = next(obj for obj in session.added if isinstance(obj, Recipe))
    assert copy.taxonomy == source.taxonomy
    assert copy.taxonomy_version == 1
    assert copy.taxonomy_user_edited is not True


class DetachSession:
    def __init__(self, authored: list[Recipe]):
        self.authored = authored
        self.added: list = []

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        for obj in self.added:
            if isinstance(obj, Recipe) and obj.id is None:
                obj.id = uuid.uuid4()

    async def execute(self, statement):
        sql = str(statement)
        if "FROM recipes JOIN recipe_households" in sql:
            return SimpleNamespace(scalars=lambda: SimpleNamespace(unique=lambda: SimpleNamespace(all=lambda: self.authored)))
        if "FROM household_members" in sql:
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: []))
        return SimpleNamespace(all=lambda: [], __iter__=lambda: iter([]))

    async def get(self, *_args):
        return None

    async def scalar(self, *_args):
        return None


@pytest.mark.asyncio
async def test_household_leave_copy_keeps_taxonomy(monkeypatch) -> None:
    original = _recipe(
        author_id=uuid.uuid4(), dish_type="soup", diet=["vegetarian"], cuisine=["italian"], taxonomy_version=1,
        taxonomy_user_edited=True,
    )
    session = DetachSession([original])
    monkeypatch.setattr(households_common, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(households_common, "queue_recipe_embedding", AsyncMock())
    monkeypatch.setattr(households_common, "_wipe_if_empty", AsyncMock())

    await households_common._detach_member(session, uuid.uuid4(), original.author_id)

    copy = next(obj for obj in session.added if isinstance(obj, Recipe))
    assert copy.taxonomy == original.taxonomy
    assert copy.taxonomy_version == 1
    assert copy.taxonomy_user_edited is not True
