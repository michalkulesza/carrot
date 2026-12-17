import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from api.broadcaster import broadcaster
from api.models import ShoppingListReorderRequest
from api.routes.shopping_list import delete_many as delete_many_module
from api.routes.shopping_list import reorder_items as reorder_module
from api.routes.shopping_list import toggle_many as toggle_many_module
from api.routes.shopping_list.delete_many import ShoppingListDeleteMany, delete_items
from api.routes.shopping_list.reorder_items import reorder_items
from api.routes.shopping_list.toggle_many import ShoppingListToggleMany, toggle_items


def _row(text: str, position: int, completed: bool = False, category: str = "produce"):
    return SimpleNamespace(
        id=uuid.uuid4(),
        text=text,
        category=category,
        completed=completed,
        position=position,
        restore_before_id=None,
        created_at=position,
        updated_at=None,
    )


def _session(*results):
    queue = list(results)

    async def execute(_statement):
        value = queue.pop(0)
        result = Mock()
        result.scalars.return_value.all.return_value = value
        return result

    return SimpleNamespace(
        execute=execute, commit=AsyncMock(), delete=AsyncMock(), refresh=AsyncMock()
    )


@pytest.fixture(autouse=True)
def _side_effects(monkeypatch):
    monkeypatch.setattr(broadcaster, "publish", AsyncMock())
    monkeypatch.setattr(broadcaster, "is_locked_by_other", lambda *_: False)
    for module in (delete_many_module, toggle_many_module, reorder_module):
        monkeypatch.setattr(module, "shopping_list_snapshot", AsyncMock(return_value=[]))
    monkeypatch.setattr(toggle_many_module, "record_shopping_events", AsyncMock())


USER = SimpleNamespace(id=uuid.uuid4())


def test_bulk_requests_cap_the_number_of_ids() -> None:
    ids = [str(uuid.uuid4()) for _ in range(201)]

    with pytest.raises(ValidationError):
        ShoppingListDeleteMany.model_validate({"ids": ids})
    with pytest.raises(ValidationError):
        ShoppingListToggleMany.model_validate({"ids": ids, "completed": True})


@pytest.mark.asyncio
async def test_delete_many_is_idempotent_and_skips_locked_items(monkeypatch) -> None:
    a, b = _row("a", 0), _row("b", 1)
    missing = uuid.uuid4()
    monkeypatch.setattr(broadcaster, "is_locked_by_other", lambda _s, item_id, _u: item_id == b.id)
    session = _session([a, b])

    result = await delete_items(
        ShoppingListDeleteMany(ids=[a.id, b.id, missing]), USER, session, uuid.uuid4()
    )

    assert result.deleted_ids == [a.id, missing]
    session.delete.assert_awaited_once_with(a)


@pytest.mark.asyncio
async def test_toggle_many_ticks_to_absolute_state_and_ignores_already_ticked() -> None:
    a, b, c = _row("a", 0), _row("b", 1), _row("c", 2, completed=True)
    session = _session([a, b], [a, b, c])

    result = await toggle_items(
        ShoppingListToggleMany(ids=[a.id, c.id], completed=True), USER, session, uuid.uuid4()
    )

    assert set(result.updated_ids) == {a.id, c.id}
    assert a.completed is True
    assert b.completed is False
    assert c.completed is True
    assert a.restore_before_id == b.id


@pytest.mark.asyncio
async def test_toggle_many_unticks_and_skips_locked(monkeypatch) -> None:
    a, b = _row("a", 0, completed=True), _row("b", 1, completed=True)
    monkeypatch.setattr(broadcaster, "is_locked_by_other", lambda _s, item_id, _u: item_id == b.id)
    session = _session([a, b], [a, b])

    result = await toggle_items(
        ShoppingListToggleMany(ids=[a.id, b.id], completed=False), USER, session, uuid.uuid4()
    )

    assert result.updated_ids == [a.id]
    assert a.completed is False
    assert b.completed is True


@pytest.mark.asyncio
async def test_toggle_many_with_unknown_ids_is_a_no_op() -> None:
    session = _session([])

    result = await toggle_items(
        ShoppingListToggleMany(ids=[uuid.uuid4()], completed=True), USER, session, uuid.uuid4()
    )

    assert result.updated_ids == []


@pytest.mark.asyncio
async def test_reorder_accepts_a_partial_board_and_leaves_other_items_alone() -> None:
    a, b, c = _row("a", 0), _row("b", 1), _row("c", 0, category="dairy_eggs")
    body = ShoppingListReorderRequest.model_validate(
        {"category_orders": {"produce": [str(b.id), str(a.id)]}}
    )

    await reorder_items(body, USER, _session([a, b, c]), uuid.uuid4())

    assert (b.position, a.position) == (0, 1)
    assert (c.category, c.position) == ("dairy_eggs", 0)


@pytest.mark.asyncio
async def test_reorder_rejects_unknown_and_duplicate_ids() -> None:
    a = _row("a", 0)
    unknown = ShoppingListReorderRequest.model_validate(
        {"category_orders": {"produce": [str(a.id), str(uuid.uuid4())]}}
    )
    duplicate = ShoppingListReorderRequest.model_validate(
        {"category_orders": {"produce": [str(a.id)], "dairy_eggs": [str(a.id)]}}
    )

    with pytest.raises(HTTPException) as unknown_error:
        await reorder_items(unknown, USER, _session([a]), uuid.uuid4())
    with pytest.raises(HTTPException) as duplicate_error:
        await reorder_items(duplicate, USER, _session([a]), uuid.uuid4())

    assert unknown_error.value.status_code == 422
    assert duplicate_error.value.status_code == 422
