import uuid
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy.dialects import postgresql

from api.models import Recipe
from api.routes.households import common as households_common
from api.routes.recipes import list_all, list_mine


def _empty_list_session() -> MagicMock:
    result = MagicMock()
    result.scalars.return_value.all.return_value = []
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)

    return session


def _order_by_sql(session: MagicMock) -> str:
    statement = session.execute.await_args.args[0]
    sql = str(statement.compile(dialect=postgresql.dialect()))

    return sql.split("ORDER BY", 1)[1].split(" LIMIT", 1)[0].strip().split("\nLIMIT", 1)[0].strip()


@pytest.fixture
def stub_list_lookups(monkeypatch: pytest.MonkeyPatch) -> None:
    for module in (list_all, list_mine):
        monkeypatch.setattr(module, "_get_favourite_ids", AsyncMock(return_value=set()))
        monkeypatch.setattr(module, "_get_household_ids_map", AsyncMock(return_value={}))
        monkeypatch.setattr(module, "_viewer_allergens", AsyncMock(return_value=frozenset()))


@pytest.mark.asyncio
@pytest.mark.usefixtures("stub_list_lookups")
async def test_household_list_is_newest_first_and_ignores_manual_order() -> None:
    session = _empty_list_session()

    await list_all.list_recipes(limit=None, offset=0, user=SimpleNamespace(id=uuid.uuid4()), session=session, household_id=uuid.uuid4())

    assert _order_by_sql(session) == "recipes.created_at DESC, recipes.id DESC"


@pytest.mark.asyncio
@pytest.mark.usefixtures("stub_list_lookups")
async def test_my_list_is_newest_first() -> None:
    session = _empty_list_session()

    await list_mine.list_my_recipes(user=SimpleNamespace(id=uuid.uuid4()), session=session)

    assert _order_by_sql(session) == "recipes.created_at DESC, recipes.id DESC"


@pytest.mark.asyncio
async def test_detached_recipe_copy_does_not_carry_manual_order(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(households_common, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(households_common, "queue_recipe_embedding", AsyncMock())
    monkeypatch.setattr(households_common, "_wipe_if_empty", AsyncMock())

    source = Recipe(
        id=uuid.uuid4(), author_id=uuid.uuid4(), title="Soup", servings=2, components=[],
        allergen_status="checked", allergens_complete=True, position=3, created_at=datetime(2026, 1, 1),
        taxonomy_version=1,
    )
    result = MagicMock()
    result.scalars.return_value.unique.return_value.all.return_value = [source]
    result.scalars.return_value.all.return_value = []
    result.all.return_value = []
    added: list = []
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)
    session.get = AsyncMock(return_value=None)
    session.flush = AsyncMock()
    session.add = added.append

    await households_common._detach_member(session, uuid.uuid4(), source.author_id)

    [copy] = [obj for obj in added if isinstance(obj, Recipe)]
    assert copy.title == "Soup"
    assert copy.position is None
