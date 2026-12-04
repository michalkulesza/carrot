from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from api.models import DishTypeTileUpdate
from api.routes.preferences import set_dish_type_tile


def _session(recipe_found: bool, prefs=None) -> MagicMock:
    session = MagicMock()
    session.scalar = AsyncMock(return_value=uuid4() if recipe_found else None)
    session.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=prefs)))
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


async def _put(dish_type: str, recipe_id: str | None, session: MagicMock):
    return await set_dish_type_tile.update_dish_type_tile(
        dish_type=dish_type,
        body=DishTypeTileUpdate(recipe_id=recipe_id),
        user=SimpleNamespace(id=uuid4()),
        session=session,
        household_id=uuid4(),
    )


@pytest.fixture(autouse=True)
def _passthrough_validate(monkeypatch) -> None:
    monkeypatch.setattr(set_dish_type_tile.UserPreferencesOut, "model_validate", staticmethod(lambda prefs: prefs))


@pytest.mark.asyncio
async def test_sets_override_on_new_preferences() -> None:
    recipe_id = str(uuid4())
    session = _session(recipe_found=True)

    prefs = await _put("dessert", recipe_id, session)

    assert prefs.dish_type_tile_overrides == {"dessert": recipe_id}
    session.add.assert_called_once_with(prefs)


@pytest.mark.asyncio
async def test_null_recipe_clears_only_that_dish_type() -> None:
    other = str(uuid4())
    existing = SimpleNamespace(dish_type_tile_overrides={"dessert": str(uuid4()), "soup": other})
    session = _session(recipe_found=False, prefs=existing)

    prefs = await _put("dessert", None, session)

    assert prefs.dish_type_tile_overrides == {"soup": other}
    session.scalar.assert_not_called()


@pytest.mark.asyncio
async def test_repeated_call_is_idempotent() -> None:
    recipe_id = str(uuid4())
    existing = SimpleNamespace(dish_type_tile_overrides={})
    session = _session(recipe_found=True, prefs=existing)

    first = await _put("dessert", recipe_id, session)
    second = await _put("dessert", recipe_id, session)

    assert first.dish_type_tile_overrides == second.dish_type_tile_overrides == {"dessert": recipe_id}


@pytest.mark.asyncio
async def test_unknown_dish_type_is_422() -> None:
    session = _session(recipe_found=True)

    with pytest.raises(HTTPException) as exc:
        await _put("pizza", str(uuid4()), session)

    assert exc.value.status_code == 422
    session.commit.assert_not_called()


@pytest.mark.asyncio
async def test_invisible_recipe_is_404() -> None:
    session = _session(recipe_found=False)

    with pytest.raises(HTTPException) as exc:
        await _put("dessert", str(uuid4()), session)

    assert exc.value.status_code == 404
    session.commit.assert_not_called()


@pytest.mark.asyncio
async def test_malformed_recipe_id_is_404() -> None:
    with pytest.raises(HTTPException) as exc:
        await _put("dessert", "not-a-uuid", _session(recipe_found=True))

    assert exc.value.status_code == 404
