import io
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException, UploadFile

from api.routes.recipes import import_many as recipes

HEADER = "title,servings,kcal_per_serving,thumbnail_url,creator_handle,components\n"


def _upload(data: bytes | str) -> UploadFile:
    if isinstance(data, str):
        data = data.encode("utf-8")
    return UploadFile(file=io.BytesIO(data), filename="recipes.csv")


async def _run(data: bytes | str, session=None) -> dict:
    return await recipes.import_recipes(
        file=_upload(data),
        user=SimpleNamespace(id=uuid.uuid4()),
        session=session or MagicMock(flush=AsyncMock(), commit=AsyncMock()),
        household_id=uuid.uuid4(),
    )


@pytest.fixture
def stub_persistence(monkeypatch):
    monkeypatch.setattr(recipes, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(recipes, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(recipes, "queue_recipe_embedding", AsyncMock())


async def _expect(data, status, fragment=""):
    with pytest.raises(HTTPException) as exc:
        await _run(data)
    assert exc.value.status_code == status
    assert fragment in exc.value.detail


@pytest.mark.asyncio
async def test_oversize_body_returns_413(monkeypatch):
    monkeypatch.setattr(recipes, "MAX_IMPORT_BYTES", 100)
    await _expect(HEADER + "A," * 200, 413, "too large")


@pytest.mark.asyncio
async def test_too_many_rows_returns_413(monkeypatch):
    monkeypatch.setattr(recipes, "MAX_IMPORT_ROWS", 3)
    await _expect(HEADER + "a,,,,,\n" * 4, 413, "too many rows")


@pytest.mark.asyncio
async def test_bad_servings_returns_400_naming_row_and_column():
    await _expect(HEADER + "ok,2,,,,\nbad,abc,,,,\n", 400, "row 3, column 'servings'")


@pytest.mark.asyncio
async def test_bad_kcal_returns_400():
    await _expect(HEADER + "bad,2,1.5e3,,,\n", 400, "kcal_per_serving")


@pytest.mark.asyncio
async def test_malformed_csv_returns_400():
    await _expect(HEADER + "a,,,," + "x" * 200_000 + ",\n", 400, "malformed")


@pytest.mark.asyncio
async def test_bad_encoding_returns_400():
    await _expect(b"\xff\xfe\x00bad", 400, "UTF-8")


@pytest.mark.asyncio
async def test_missing_title_column_returns_400():
    await _expect("name,servings\nx,1\n", 400, "missing required columns")


@pytest.mark.asyncio
async def test_valid_csv_imports(stub_persistence):
    session = MagicMock(flush=AsyncMock(), commit=AsyncMock())
    result = await _run(
        HEADER + 'Soup,4,300,,me,"[]"\nPlain,,,,,\n', session=session
    )
    assert result == {"imported": 2}
    assert session.add.call_count == 2
    session.commit.assert_awaited_once()
