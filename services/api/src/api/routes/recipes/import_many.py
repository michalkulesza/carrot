import csv
import io
import json
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, clamp_servings
from api.routes.context import get_active_household_id
from api.services.embeddings import queue_recipe_embedding
from api.services.allergen_keys import components_fully_checked
from api.services.allergen_rechecks import ensure_allergen_checks
from api.services.text_sanitizing import sanitize_recipe
from api.showcase_limits import UPLOAD_BUCKET, showcase_quota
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
                detail=f"CSV file too large (max {MAX_IMPORT_BYTES // (1024 * 1024)} MB)",
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _parse_import_int(row: dict, column: str, row_number: int) -> int | None:
    value = (row.get(column) or "").strip()
    if not value:
        return None
    try:
        return int(value)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid CSV: row {row_number}, column '{column}' must be a whole number",
        )


def _parse_import_rows(raw: str) -> list[dict]:
    reader = csv.DictReader(io.StringIO(raw))
    try:
        fieldnames = reader.fieldnames
        if not fieldnames or "title" not in fieldnames:
            raise HTTPException(status_code=400, detail="Invalid CSV: missing required columns")
        rows: list[dict] = []
        for row in reader:
            if len(rows) >= MAX_IMPORT_ROWS:
                raise HTTPException(
                    status_code=413,
                    detail=f"CSV has too many rows (max {MAX_IMPORT_ROWS})",
                )
            rows.append(row)
    except csv.Error:
        raise HTTPException(status_code=400, detail="Invalid CSV: file is malformed")
    return rows


@router.post("/import", dependencies=[Depends(showcase_quota(UPLOAD_BUCKET))])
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
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded")

    rows = _parse_import_rows(raw)

    # Validate every row before inserting anything so a bad row fails the whole import.
    parsed: list[tuple[dict, int | None, int | None]] = []
    for index, row in enumerate(rows, start=2):  # row 1 is the header
        servings = _parse_import_int(row, "servings", index)
        kcal = _parse_import_int(row, "kcal_per_serving", index)
        parsed.append((row, servings, kcal))

    count = 0
    for row, servings, kcal in parsed:
        try:
            components = json.loads(row.get("components") or "[]")
        except json.JSONDecodeError:
            components = []

        recipe = Recipe(
            author_id=user.id,
            title=row.get("title") or "Untitled",
            servings=clamp_servings(servings) if servings is not None else None,
            kcal_per_serving=kcal,
            thumbnail_url=row.get("thumbnail_url") or None,
            creator_handle=row.get("creator_handle") or None,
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
    return {"imported": count}
