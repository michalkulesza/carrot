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
from api.users import User, current_active_user
from api.services.recipe_queries import _link_recipe_to_household

router = APIRouter()


@router.post("/import")
async def import_recipes(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    content = await file.read()
    try:
        raw = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded")

    reader = csv.DictReader(io.StringIO(raw))
    if not reader.fieldnames or "title" not in reader.fieldnames:
        raise HTTPException(status_code=400, detail="Invalid CSV: missing required columns")

    count = 0
    for row in reader:
        try:
            components = json.loads(row.get("components") or "[]")
        except json.JSONDecodeError:
            components = []

        recipe = Recipe(
            author_id=user.id,
            title=row.get("title") or "Untitled",
            servings=clamp_servings(int(row["servings"])) if row.get("servings") else None,
            kcal_per_serving=int(row["kcal_per_serving"]) if row.get("kcal_per_serving") else None,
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
