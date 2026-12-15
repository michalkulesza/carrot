import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from api.models import MAX_BULK_RECIPE_IDS, RecipesDeleteRequest
from api.routes.recipes import common, delete_many
from api.routes.context import get_scope_key


class FakeResult:
    def __init__(self, rows):
        self.rows = rows

    def scalars(self):
        return self

    def all(self):
        return self.rows


class FakeSession:
    def __init__(self, existing):
        self.existing = existing
        self.deleted: list = []
        self.committed = False

    async def execute(self, statement):
        return FakeResult(self.existing)

    async def delete(self, recipe):
        self.deleted.append(recipe)

    async def commit(self):
        self.committed = True


def _user():
    return SimpleNamespace(id=uuid.uuid4())


def _recipe(author_id, thumbnail_url=None):
    return SimpleNamespace(id=uuid.uuid4(), author_id=author_id, thumbnail_url=thumbnail_url)


@pytest.fixture
def deps(monkeypatch):
    deps = SimpleNamespace(
        linked=AsyncMock(return_value={}),
        publish=AsyncMock(),
        thumbnails=AsyncMock(),
    )
    monkeypatch.setattr(delete_many, "_get_household_ids_map", deps.linked)
    monkeypatch.setattr(common.broadcaster, "publish", deps.publish)
    monkeypatch.setattr(delete_many, "delete_unreferenced_thumbnail", deps.thumbnails)
    return deps


async def _delete(user, session, recipe_ids, client_id=None):
    await delete_many.delete_recipes(RecipesDeleteRequest(recipe_ids=recipe_ids), client_id, user, session)


@pytest.mark.asyncio
async def test_deletes_all_authored_recipes(deps):
    user = _user()
    existing = [_recipe(user.id), _recipe(user.id)]
    session = FakeSession(existing)

    await _delete(user, session, [recipe.id for recipe in existing])

    assert session.deleted == existing
    assert session.committed


@pytest.mark.asyncio
async def test_duplicate_ids_are_accepted(deps):
    user = _user()
    existing = [_recipe(user.id)]
    session = FakeSession(existing)

    await _delete(user, session, [existing[0].id, existing[0].id])

    assert session.deleted == existing


@pytest.mark.asyncio
async def test_unknown_ids_are_ignored_and_empty_result_succeeds(deps):
    session = FakeSession([])

    await _delete(_user(), session, [uuid.uuid4(), uuid.uuid4()])

    assert session.deleted == []
    assert not session.committed
    deps.publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_partially_deleted_batch_succeeds(deps):
    user = _user()
    existing = [_recipe(user.id)]
    session = FakeSession(existing)

    await _delete(user, session, [existing[0].id, uuid.uuid4()])

    assert session.deleted == existing


@pytest.mark.asyncio
async def test_non_author_recipe_rejects_whole_batch(deps):
    user = _user()
    session = FakeSession([_recipe(user.id), _recipe(uuid.uuid4())])

    with pytest.raises(HTTPException) as error:
        await _delete(user, session, [uuid.uuid4(), uuid.uuid4()])

    assert error.value.status_code == 403
    assert session.deleted == []
    assert not session.committed
    deps.publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_broadcasts_each_recipe_to_its_households(deps):
    user = _user()
    first, second = _recipe(user.id), _recipe(user.id)
    household_a, household_b = uuid.uuid4(), uuid.uuid4()
    deps.linked.return_value = {first.id: [household_a, household_b], second.id: [household_b]}
    session = FakeSession([first, second])

    await _delete(user, session, [first.id, second.id])

    published = {(call.args[0], call.args[1]["id"]) for call in deps.publish.await_args_list}
    assert published == {
        (get_scope_key("recipes", user.id, household_a), str(first.id)),
        (get_scope_key("recipes", user.id, household_b), str(first.id)),
        (get_scope_key("recipes", user.id, household_b), str(second.id)),
    }
    assert deps.publish.await_count == 3


@pytest.mark.asyncio
async def test_thumbnail_shared_by_batch_is_checked_once_after_commit(deps):
    user = _user()
    first = _recipe(user.id, "https://img/shared.jpg")
    second = _recipe(user.id, "https://img/shared.jpg")
    third = _recipe(user.id, "https://img/other.jpg")
    without_thumbnail = _recipe(user.id)
    session = FakeSession([first, second, third, without_thumbnail])

    await _delete(user, session, [recipe.id for recipe in session.existing])

    assert [call.args for call in deps.thumbnails.await_args_list] == [
        (session, "https://img/shared.jpg"),
        (session, "https://img/other.jpg"),
    ]


@pytest.mark.asyncio
async def test_recipe_locked_by_another_client_rejects_whole_batch(monkeypatch, deps):
    user = _user()
    existing = [_recipe(user.id), _recipe(user.id)]
    session = FakeSession(existing)
    locked_id = existing[1].id

    def fake_lock_check(recipe_id, _user, _client_id):
        if recipe_id == locked_id:
            raise HTTPException(status_code=409, detail={"code": "recipe_locked"})

    monkeypatch.setattr(delete_many, "_raise_if_locked_by_other", fake_lock_check)

    with pytest.raises(HTTPException) as error:
        await _delete(user, session, [recipe.id for recipe in existing], client_id="client-a")

    assert error.value.status_code == 409
    assert session.deleted == []
    assert not session.committed
    deps.thumbnails.assert_not_awaited()


def test_empty_list_is_rejected():
    with pytest.raises(ValidationError):
        RecipesDeleteRequest(recipe_ids=[])


def test_too_many_ids_are_rejected():
    with pytest.raises(ValidationError):
        RecipesDeleteRequest(recipe_ids=[uuid.uuid4() for _ in range(MAX_BULK_RECIPE_IDS + 1)])
