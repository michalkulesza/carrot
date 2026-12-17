import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from sqlalchemy.dialects import postgresql

from api.routes.recipes import list_all


async def _statement(**kwargs) -> str:
    result = MagicMock()
    result.scalars.return_value.all.return_value = []
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)
    await list_all.list_recipes(user=SimpleNamespace(id=uuid.uuid4()), session=session, household_id=uuid.uuid4(), **kwargs)
    statement = session.execute.await_args.args[0]
    return str(statement.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}))


@pytest.fixture(autouse=True)
def _stub(monkeypatch):
    monkeypatch.setattr(list_all, "_get_favourite_ids", AsyncMock(return_value=set()))
    monkeypatch.setattr(list_all, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(list_all, "_viewer_allergens", AsyncMock(return_value=frozenset()))


@pytest.mark.asyncio
async def test_unpaginated_response_is_capped() -> None:
    sql = await _statement(limit=None, offset=0)
    assert f"LIMIT {list_all.UNPAGINATED_CAP}" in sql


@pytest.mark.asyncio
async def test_limit_and_offset_are_applied() -> None:
    sql = await _statement(limit=20, offset=40)
    assert "LIMIT 20" in sql and "OFFSET 40" in sql
