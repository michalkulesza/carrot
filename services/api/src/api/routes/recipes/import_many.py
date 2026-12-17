import csv
import io
import json
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import TypeAdapter, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.models import (
    MAX_COMPONENTS,
    MAX_CREATOR_HANDLE_LENGTH,
    MAX_TITLE_LENGTH,
    Recipe,
    SaveComponent,
    clamp_servings,
)
from api.safe_url import HttpUrlStr
from api.services import r2
from api.routes.context import get_active_household_id
from api.services.embeddings import queue_recipe_embedding
from api.services.allergen_keys import components_fully_checked
from api.services.allergen_rechecks import ensure_allergen_checks
from api.services.text_sanitizing import sanitize_recipe
from api.showcase_limits import UPLOAD_BUCKET
from api.spreadsheet_safety import unescape_cell
from api.user_limits import UPLOADS, user_quota
from api.users import User, current_active_user
from api.services.recipe_queries import _link_recipe_to_household

router = APIRouter()


MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 1000
_IMPORT_READ_CHUNK = 64 * 1024


async def _read_import_body(file: UploadFile) -> bytes:
    chunks: list[bytes] = []
    total = 0
    while chunk := await file.read(_IMPORT_READ_CHUNK):
        total += len(chunk)
        if total > MAX_IMPORT_BYTES:
            raise HTTPException(
                status_code=413,
                detail={
                    "code": "CSV_TOO_LARGE",
                    "max": MAX_IMPORT_BYTES // (1024 * 1024),
                    "message": f"CSV file too large (max {MAX_IMPORT_BYTES // (1024 * 1024)} MB)",
                },
            )
        chunks.append(chunk)
    return b"".join(chunks)


_COMPONENTS_ADAPTER = TypeAdapter(list[SaveComponent])
_THUMBNAIL_ADAPTER = TypeAdapter(HttpUrlStr)


class _RowError(Exception):
    pass


def _parse_components(raw: str | None) -> list[dict]:
    if not (raw or "").strip():
        return []
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        raise _RowError("components is not valid JSON")
    if not isinstance(data, list) or len(data) > MAX_COMPONENTS:
        raise _RowError(f"components must be a list of at most {MAX_COMPONENTS} items")
    # Older exports predate some fields; fill the defaults the app uses for legacy stored components.
    data = [
        {"yield_note": "", "ingredients": [], "steps": [], **item} if isinstance(item, dict) else item
        for item in data
    ]
    try:
        validated = _COMPONENTS_ADAPTER.validate_python(data)
    except ValidationError:
        raise _RowError("components are invalid")
    return [component.model_dump() for component in validated]


async def _parse_thumbnail(raw: str | None, session: AsyncSession, user_id: uuid.UUID) -> str | None:
    value = (raw or "").strip()
    if not value:
        return None
    try:
        url = _THUMBNAIL_ADAPTER.validate_python(value)
    except ValidationError:
        raise _RowError("thumbnail_url must be an http(s) URL")
    if settings.r2_public_url and url.startswith(settings.r2_public_url):
        # Our own bucket: only an image uploaded for one of the user's own recipes may be referenced.
        key = r2.thumbnail_key(url)
        try:
            owner_recipe_id = uuid.UUID(key.split("/")[1]) if key else None
        except ValueError:
            owner_recipe_id = None
        owned = (
            owner_recipe_id is not None
            and await session.scalar(
                select(Recipe.id).where(Recipe.id == owner_recipe_id, Recipe.author_id == user_id)
            )
            is not None
        )
        if not owned:
            raise _RowError("thumbnail_url points at an image you do not own")
    return url or None


def _parse_import_int(row: dict, column: str, row_number: int) -> int | None:
    value = (row.get(column) or "").strip()
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "CSV_INVALID_ROW",
                "row": row_number,
                "column": column,
                "message": f"Invalid CSV: row {row_number}, column '{column}' must be a whole number",
            },
        )


def _parse_import_rows(raw: str) -> list[dict]:
    reader = csv.DictReader(io.StringIO(raw))
    try:
        fieldnames = reader.fieldnames
        if not fieldnames or "title" not in fieldnames:
            raise HTTPException(status_code=400, detail={"code": "CSV_INVALID", "message": "Invalid CSV: missing required columns"})
        rows: list[dict] = []
        for row in reader:
            if len(rows) >= MAX_IMPORT_ROWS:
                raise HTTPException(
                    status_code=413,
                    detail={
                        "code": "CSV_TOO_MANY_ROWS",
                        "max": MAX_IMPORT_ROWS,
                        "message": f"CSV has too many rows (max {MAX_IMPORT_ROWS})",
                    },
                )
            rows.append(row)
    except csv.Error:
        raise HTTPException(status_code=400, detail={"code": "CSV_INVALID", "message": "Invalid CSV: file is malformed"})
    return rows


@router.post("/import", dependencies=[Depends(user_quota(UPLOADS, UPLOAD_BUCKET))])
async def import_recipes(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    content = await _read_import_body(file)
    try:
        raw = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail={"code": "CSV_INVALID", "message": "File must be UTF-8 encoded"})

    rows = _parse_import_rows(raw)

    # Validate every row before inserting anything so a bad row fails the whole import.
    parsed: list[tuple[int, dict, int | None, int | None]] = []
    for index, row in enumerate(rows, start=2):  # row 1 is the header
        servings = _parse_import_int(row, "servings", index)
        kcal = _parse_import_int(row, "kcal_per_serving", index)
        parsed.append((index, row, servings, kcal))

    count = 0
    errors: list[dict] = []
    for index, row, servings, kcal in parsed:
        # Rows whose content fails validation are skipped and reported; the rest still import.
        title = unescape_cell(row.get("title") or "") or "Untitled"
        handle = unescape_cell(row.get("creator_handle") or "") or None
        try:
            if len(title) > MAX_TITLE_LENGTH:
                raise _RowError(f"title must be at most {MAX_TITLE_LENGTH} characters")
            if handle is not None and len(handle) > MAX_CREATOR_HANDLE_LENGTH:
                raise _RowError(f"creator_handle must be at most {MAX_CREATOR_HANDLE_LENGTH} characters")
            components = _parse_components(row.get("components"))
            thumbnail_url = await _parse_thumbnail(unescape_cell(row.get("thumbnail_url") or ""), session, user.id)
        except _RowError as exc:
            errors.append({"row": index, "error": str(exc)})
            continue

        recipe = Recipe(
            author_id=user.id,
            title=title,
            servings=clamp_servings(servings) if servings is not None else None,
            kcal_per_serving=kcal,
            thumbnail_url=thumbnail_url,
            creator_handle=handle,
            components=components,
        )
        sanitize_recipe(recipe)
        recipe.allergens_complete = components_fully_checked(recipe.components)
        session.add(recipe)
        await session.flush()
        await _link_recipe_to_household(session, recipe.id, household_id)
        await ensure_allergen_checks(session, [recipe.id])
        await queue_recipe_embedding(session, recipe)
        count += 1

    await session.commit()
    return {"imported": count, "errors": errors}
