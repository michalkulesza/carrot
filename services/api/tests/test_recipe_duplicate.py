import uuid
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from api.config import settings
from api.models import Recipe, RecipeDuplicateRequest, RecipeDuplication
from api.routes.recipes import duplicate as duplicate_route
from api.services import r2

R2_URL = "https://img.example.com"


def _source(**overrides) -> Recipe:
    values = dict(
        id=uuid.uuid4(), author_id=uuid.uuid4(), title="Soup", source_title="Grandma's soup", servings=4,
        total_time_minutes=30, kcal_per_serving=400, protein_per_serving=20, fat_per_serving=10, carbs_per_serving=50,
        thumbnail_url="https://example.com/soup.jpg", creator_handle="@chef", source_url="https://example.com/soup",
        components=[{"title": None, "ingredients": ["1 onion"], "steps": ["Chop."], "ingredient_flags": [{"allergens": []}]}],
        issue_codes=["missing_time"], nutrition_provenance={"source": "llm"}, nutrition_status="estimated",
        total_time_provenance={"status": "known"}, allergen_status="checked", allergens_complete=True,
        overview="Warm.", notes="Add salt.", source_notes="From the video.", edit_version=7, position=3,
        created_at=datetime(2026, 1, 1), updated_at=datetime(2026, 1, 1), taxonomy_user_edited=True,
        taxonomy_version=2, dish_type="soup", meal=["dinner"], diet=["vegetarian"], protein=[], carb=[],
        cuisine=["italian"], method=["one-pot"],
    )
    values.update(overrides)
    return Recipe(**values)


async def _refresh(recipe: Recipe) -> None:
    recipe.created_at = recipe.updated_at = datetime(2026, 1, 1)
    recipe.edit_version = 1


class DuplicateSession:
    def __init__(self, scalar_results: list, flush_error_on: type | None = None):
        self.scalar = AsyncMock(side_effect=scalar_results)
        self.added: list = []
        self.flush_error_on = flush_error_on
        self.rolled_back = False
        self.committed = False
        self.refresh = AsyncMock(side_effect=_refresh)

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        for obj in self.added:
            if isinstance(obj, Recipe) and obj.id is None:
                obj.id = uuid.uuid4()
            if self.flush_error_on is not None and isinstance(obj, self.flush_error_on):
                raise IntegrityError("insert", {}, Exception("duplicate key"))

    async def rollback(self):
        self.rolled_back = True

    async def commit(self):
        self.committed = True

    @property
    def new_recipes(self) -> list[Recipe]:
        return [obj for obj in self.added if isinstance(obj, Recipe)]


@pytest.fixture
def route_deps(monkeypatch):
    deps = SimpleNamespace(
        link=AsyncMock(), allergens=AsyncMock(), embedding=AsyncMock(), publish=AsyncMock(),
    )
    monkeypatch.setattr(duplicate_route, "_link_recipe_to_household", deps.link)
    monkeypatch.setattr(duplicate_route, "ensure_allergen_checks", deps.allergens)
    monkeypatch.setattr(duplicate_route, "queue_recipe_embedding", deps.embedding)
    monkeypatch.setattr(duplicate_route, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(duplicate_route, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(duplicate_route, "_get_favourite_ids", AsyncMock(return_value=set()))
    monkeypatch.setattr(duplicate_route.broadcaster, "publish", deps.publish)
    monkeypatch.setattr(settings, "r2_endpoint_url", "")
    return deps


async def _duplicate(session, source_id, *, body=None, key=None, household_id=None):
    return await duplicate_route.duplicate_recipe(
        recipe_id=source_id,
        body=body,
        idempotency_key=key,
        user=SimpleNamespace(id=uuid.uuid4(), active_household_id=household_id),
        session=session,
        active_household_id=household_id or uuid.uuid4(),
    )


@pytest.mark.asyncio
async def test_duplicate_copies_content_into_active_household(route_deps) -> None:
    source = _source()
    session = DuplicateSession([source])
    household_id = uuid.uuid4()

    out = await _duplicate(session, source.id, household_id=household_id)

    [duplicate] = session.new_recipes
    assert duplicate.id != source.id
    assert duplicate.title == "Soup (copy)"
    for field in (
        "source_title", "servings", "total_time_minutes", "kcal_per_serving", "protein_per_serving",
        "fat_per_serving", "carbs_per_serving", "thumbnail_url", "creator_handle", "source_url", "components",
        "issue_codes", "nutrition_provenance", "nutrition_status", "total_time_provenance", "overview", "notes",
        "source_notes", "taxonomy_version", "taxonomy_user_edited",
    ):
        assert getattr(duplicate, field) == getattr(source, field), field
    assert duplicate.taxonomy == source.taxonomy
    assert duplicate.components is not source.components
    assert duplicate.position is None
    route_deps.link.assert_awaited_once_with(session, duplicate.id, household_id)
    assert session.committed
    assert out.id == duplicate.id
    assert out.household_ids == [household_id]


@pytest.mark.asyncio
async def test_duplicate_into_member_household(route_deps, monkeypatch) -> None:
    source = _source()
    session = DuplicateSession([source])
    target = uuid.uuid4()
    monkeypatch.setattr(duplicate_route, "_user_household_ids", AsyncMock(return_value={target}))

    out = await _duplicate(session, source.id, body=RecipeDuplicateRequest(household_id=target))

    route_deps.link.assert_awaited_once_with(session, session.new_recipes[0].id, target)
    assert out.household_ids == [target]


@pytest.mark.asyncio
async def test_duplicate_into_non_member_household_is_403(route_deps, monkeypatch) -> None:
    source = _source()
    session = DuplicateSession([source])
    monkeypatch.setattr(duplicate_route, "_user_household_ids", AsyncMock(return_value={uuid.uuid4()}))

    with pytest.raises(HTTPException) as error:
        await _duplicate(session, source.id, body=RecipeDuplicateRequest(household_id=uuid.uuid4()))

    assert error.value.status_code == 403
    assert session.new_recipes == []


@pytest.mark.asyncio
async def test_duplicate_is_independent_of_source(route_deps) -> None:
    source = _source()
    session = DuplicateSession([source])

    await _duplicate(session, source.id)

    [duplicate] = session.new_recipes
    duplicate.components[0]["ingredients"].append("2 carrots")
    assert source.components[0]["ingredients"] == ["1 onion"]
    assert not any(isinstance(obj, RecipeDuplication) for obj in session.added)


@pytest.mark.asyncio
async def test_duplicate_uses_requested_title(route_deps) -> None:
    source = _source()
    session = DuplicateSession([source])

    await _duplicate(session, source.id, body=RecipeDuplicateRequest(title="Zupa (kopia)"))

    assert session.new_recipes[0].title == "Zupa (kopia)"


@pytest.mark.asyncio
async def test_duplicate_queues_embedding_allergens_and_broadcasts(route_deps) -> None:
    source = _source()
    session = DuplicateSession([source])

    await _duplicate(session, source.id)

    [duplicate] = session.new_recipes
    route_deps.allergens.assert_awaited_once_with(session, [duplicate.id])
    route_deps.embedding.assert_awaited_once_with(session, duplicate)
    route_deps.publish.assert_awaited_once()
    assert route_deps.publish.await_args.args[1] == {"type": "recipe_changed", "id": str(duplicate.id)}


@pytest.mark.asyncio
async def test_duplicate_of_unknown_recipe_is_404(route_deps) -> None:
    session = DuplicateSession([None])

    with pytest.raises(HTTPException) as error:
        await _duplicate(session, uuid.uuid4())

    assert error.value.status_code == 404
    assert session.new_recipes == []


@pytest.mark.asyncio
async def test_retry_with_same_idempotency_key_returns_existing_copy(route_deps) -> None:
    existing = _source(title="Soup (copy)")
    session = DuplicateSession([existing])

    out = await _duplicate(session, uuid.uuid4(), key="key-1")

    assert out.id == existing.id
    assert session.added == []
    assert not session.committed
    route_deps.publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_first_request_with_idempotency_key_records_it(route_deps) -> None:
    source = _source()
    session = DuplicateSession([None, source])

    await _duplicate(session, source.id, key="key-1")

    [record] = [obj for obj in session.added if isinstance(obj, RecipeDuplication)]
    assert record.idempotency_key == "key-1"
    assert record.recipe_id == session.new_recipes[0].id


@pytest.mark.asyncio
async def test_concurrent_retry_losing_the_race_returns_winner(route_deps) -> None:
    source = _source()
    winner = _source(title="Soup (copy)")
    session = DuplicateSession([None, source, winner], flush_error_on=RecipeDuplication)

    out = await _duplicate(session, source.id, key="key-1")

    assert session.rolled_back
    assert not session.committed
    assert out.id == winner.id
    route_deps.publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_r2_photo_is_copied_not_shared(route_deps, monkeypatch) -> None:
    monkeypatch.setattr(settings, "r2_endpoint_url", "https://r2.example.com")
    monkeypatch.setattr(settings, "r2_access_key_id", "id")
    monkeypatch.setattr(settings, "r2_bucket_name", "bucket")
    monkeypatch.setattr(settings, "r2_public_url", R2_URL)
    client = MagicMock()
    monkeypatch.setattr(r2, "_s3_client", lambda: client)
    source = _source(thumbnail_url=f"{R2_URL}/thumbnails/old/photo.jpg")
    session = DuplicateSession([source])

    await _duplicate(session, source.id)

    [duplicate] = session.new_recipes
    assert duplicate.thumbnail_url.startswith(f"{R2_URL}/thumbnails/{duplicate.id}/")
    copied = [(call.kwargs["CopySource"]["Key"], call.kwargs["Key"]) for call in client.copy_object.call_args_list]
    new_key = duplicate.thumbnail_url[len(R2_URL) + 1:]
    assert copied == [
        ("thumbnails/old/photo.jpg", new_key),
        ("thumbnails/old/photo_sm.jpg", r2.small_key(new_key)),
    ]


@pytest.mark.asyncio
async def test_external_photo_url_is_reused(route_deps, monkeypatch) -> None:
    monkeypatch.setattr(settings, "r2_endpoint_url", "https://r2.example.com")
    monkeypatch.setattr(settings, "r2_access_key_id", "id")
    monkeypatch.setattr(settings, "r2_bucket_name", "bucket")
    monkeypatch.setattr(settings, "r2_public_url", R2_URL)
    client = MagicMock()
    monkeypatch.setattr(r2, "_s3_client", lambda: client)
    source = _source(thumbnail_url="https://cdn.example.org/soup.jpg")
    session = DuplicateSession([source])

    await _duplicate(session, source.id)

    assert session.new_recipes[0].thumbnail_url == "https://cdn.example.org/soup.jpg"
    client.copy_object.assert_not_called()


@pytest.mark.asyncio
async def test_failed_photo_copy_aborts_without_committing(route_deps, monkeypatch) -> None:
    monkeypatch.setattr(settings, "r2_endpoint_url", "https://r2.example.com")
    monkeypatch.setattr(settings, "r2_access_key_id", "id")
    monkeypatch.setattr(settings, "r2_bucket_name", "bucket")
    monkeypatch.setattr(settings, "r2_public_url", R2_URL)
    client = MagicMock()
    client.copy_object.side_effect = RuntimeError("boom")
    monkeypatch.setattr(r2, "_s3_client", lambda: client)
    monkeypatch.setattr(duplicate_route, "report_service_failure", MagicMock())
    source = _source(thumbnail_url=f"{R2_URL}/thumbnails/old/photo.jpg")
    session = DuplicateSession([source])

    with pytest.raises(HTTPException) as error:
        await _duplicate(session, source.id)

    assert error.value.status_code == 502
    assert not session.committed
