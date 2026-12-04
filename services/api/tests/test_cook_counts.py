import uuid
from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from sqlalchemy.dialects import postgresql

from api.routes.recipes import router
from api.routes.recipes.common import _parse_cook_counts_today
from api.routes.recipes.cook_counts import _cook_counts_statement, recipe_cook_counts

SERVER_TODAY = date(2026, 7, 14)


def _sql() -> str:
    statement = _cook_counts_statement(uuid.uuid4(), SERVER_TODAY)
    return str(statement.compile(dialect=postgresql.dialect()))


def test_counts_distinct_days_grouped_by_recipe() -> None:
    sql = _sql()

    assert "count(DISTINCT meal_plan_entries.date)" in sql
    assert "GROUP BY meal_plan_entries.recipe_id" in sql


def test_today_is_excluded() -> None:
    sql = _sql()

    assert "meal_plan_entries.date <" in sql
    assert "<=" not in sql


def test_scoped_to_household_only() -> None:
    sql = _sql()

    assert "meal_plan_entries.household_id =" in sql
    assert "user_id =" not in sql


def test_text_entries_are_excluded() -> None:
    assert "meal_plan_entries.recipe_id IS NOT NULL" in _sql()


@pytest.mark.asyncio
async def test_route_returns_counts_keyed_by_recipe_id() -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    result = SimpleNamespace(all=lambda: [(first, 3), (second, 1)])
    session = SimpleNamespace(execute=AsyncMock(return_value=result))

    counts = await recipe_cook_counts(
        today=date.today().isoformat(),
        user=SimpleNamespace(),
        session=session,
        household_id=uuid.uuid4(),
    )

    assert counts == {str(first): 3, str(second): 1}
    session.execute.assert_awaited_once()


@pytest.mark.parametrize("value", ["20260714", "2026-7-14", "2026-02-30", "not-a-date", ""])
def test_rejects_malformed_today(value: str) -> None:
    with pytest.raises(HTTPException) as exc_info:
        _parse_cook_counts_today(value, SERVER_TODAY)

    assert exc_info.value.status_code == 400


@pytest.mark.parametrize("offset", [-2, 2, 30])
def test_rejects_today_far_from_server_date(offset: int) -> None:
    value = (SERVER_TODAY + timedelta(days=offset)).isoformat()

    with pytest.raises(HTTPException) as exc_info:
        _parse_cook_counts_today(value, SERVER_TODAY)

    assert exc_info.value.status_code == 400


@pytest.mark.parametrize("offset", [-1, 0, 1])
def test_accepts_today_within_one_day(offset: int) -> None:
    expected = SERVER_TODAY + timedelta(days=offset)

    assert _parse_cook_counts_today(expected.isoformat(), SERVER_TODAY) == expected


def test_route_is_not_shadowed_by_recipe_id_route() -> None:
    paths = [route.path for route in router.routes if "GET" in getattr(route, "methods", set())]

    assert paths.index("/recipes/cook-counts") < paths.index("/recipes/{recipe_id}")
