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
    assert fragment in exc.value.detail["message"]
    return exc.value.detail


@pytest.mark.asyncio
async def test_oversize_body_returns_413(monkeypatch):
    monkeypatch.setattr(recipes, "MAX_IMPORT_BYTES", 100)
    detail = await _expect(HEADER + "A," * 200, 413, "too large")
    assert detail["code"] == "CSV_TOO_LARGE"


@pytest.mark.asyncio
async def test_too_many_rows_returns_413(monkeypatch):
    monkeypatch.setattr(recipes, "MAX_IMPORT_ROWS", 3)
    detail = await _expect(HEADER + "a,,,,,\n" * 4, 413, "too many rows")
    assert detail["code"] == "CSV_TOO_MANY_ROWS"
    assert detail["max"] == 3


@pytest.mark.asyncio
async def test_bad_servings_returns_400_naming_row_and_column():
    detail = await _expect(HEADER + "ok,2,,,,\nbad,abc,,,,\n", 400, "row 3, column 'servings'")
    assert detail["code"] == "CSV_INVALID_ROW"
    assert (detail["row"], detail["column"]) == (3, "servings")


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
    assert result == {"imported": 2, "errors": []}
    assert session.add.call_count == 2
    session.commit.assert_awaited_once()


def _csv_row(title="T", thumb="", handle="", components="[]") -> str:
    import csv as _csv
    import io as _io

    out = _io.StringIO()
    _csv.writer(out, lineterminator="\n").writerow([title, "", "", thumb, handle, components])
    return out.getvalue()


_GOOD_COMPONENT = '[{"name":"A","yield_note":"","ingredients":["1 egg"],"steps":["cook"]}]'


@pytest.mark.asyncio
async def test_invalid_components_row_skipped_and_reported(stub_persistence):
    session = MagicMock(flush=AsyncMock(), commit=AsyncMock())
    data = HEADER + _csv_row("ok", components=_GOOD_COMPONENT) + _csv_row("bad", components='[{"name":1}]') + _csv_row("junk", components="{nope")
    result = await _run(data, session=session)
    assert result["imported"] == 1
    assert result["errors"] == [
        {"row": 3, "error": "components are invalid"},
        {"row": 4, "error": "components is not valid JSON"},
    ]
    assert session.add.call_args.args[0].components[0]["ingredients"] == ["1 egg"]


@pytest.mark.asyncio
async def test_non_http_thumbnail_and_long_fields_rejected(stub_persistence):
    data = HEADER + _csv_row("a", thumb="javascript:alert(1)") + _csv_row("t" * 301) + _csv_row("h", handle="x" * 51) + _csv_row("ok", thumb="https://x.test/a.jpg")
    result = await _run(data)
    assert result["imported"] == 1
    assert [e["row"] for e in result["errors"]] == [2, 3, 4]


@pytest.mark.asyncio
async def test_foreign_r2_thumbnail_rejected_and_own_allowed(stub_persistence, monkeypatch):
    monkeypatch.setattr(recipes.settings, "r2_public_url", "https://img.test")
    own_recipe = uuid.uuid4()
    url = f"https://img.test/thumbnails/{own_recipe}/{uuid.uuid4()}.jpg"
    session = MagicMock(flush=AsyncMock(), commit=AsyncMock(), scalar=AsyncMock(side_effect=[None, own_recipe]))
    data = HEADER + _csv_row("foreign", thumb=url) + _csv_row("own", thumb=url) + _csv_row("weird", thumb="https://img.test/other/x.jpg")
    result = await _run(data, session=session)
    assert result["imported"] == 1
    assert [e["row"] for e in result["errors"]] == [2, 4]


@pytest.mark.asyncio
async def test_old_export_component_without_newer_fields_imports(stub_persistence):
    session = MagicMock(flush=AsyncMock(), commit=AsyncMock())
    old = '[{"name":"A","ingredients":["1 egg"],"steps":["cook"]}]'
    result = await _run(HEADER + _csv_row("old", components=old), session=session)
    assert result == {"imported": 1, "errors": []}
    assert session.add.call_args.args[0].components[0]["yield_note"] == ""


@pytest.mark.asyncio
async def test_formula_escaped_cells_round_trip(stub_persistence):
    from api.spreadsheet_safety import escape_cell

    session = MagicMock(flush=AsyncMock(), commit=AsyncMock())
    data = HEADER + _csv_row(escape_cell("=SUM(1)"), handle=escape_cell("@me"))
    result = await _run(data, session=session)
    assert result["imported"] == 1
    recipe = session.add.call_args.args[0]
    assert recipe.title == "=SUM(1)"
    assert recipe.creator_handle == "@me"
