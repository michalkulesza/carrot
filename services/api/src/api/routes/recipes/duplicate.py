import asyncio
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.config import settings
from api.database import get_async_session
from api.models import Recipe, RecipeDuplicateRequest, RecipeDuplication, RecipeOut
from api.routes.context import get_active_household_id, get_scope_key
from api.services import ai_consent
from api.services.embeddings import queue_recipe_embedding
from api.services.recipe_duplication import build_recipe_copy
from api.services.monitoring import report_service_failure
from api.services.allergen_rechecks import ensure_allergen_checks
from api.services.text_sanitizing import sanitize_recipe
from api.users import User, current_active_user
from api.services.recipe_queries import (
    _build_recipe_out,
    _get_household_ids_map,
    _link_recipe_to_household,
    _recipe_filter,
)
from api.routes.recipes.common import _get_favourite_ids, _require_member_of, _user_household_ids, _viewer_allergens

router = APIRouter()


async def _existing_duplicate(session: AsyncSession, user_id: uuid.UUID, idempotency_key: str) -> Recipe | None:
    return await session.scalar(
        select(Recipe)
        .join(RecipeDuplication, RecipeDuplication.recipe_id == Recipe.id)
        .where(RecipeDuplication.user_id == user_id, RecipeDuplication.idempotency_key == idempotency_key)
    )


async def _duplicate_out(session: AsyncSession, recipe: Recipe, user: User, household_id: uuid.UUID) -> RecipeOut:
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    favourite_ids = await _get_favourite_ids(session, user.id)
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens))


async def _copied_thumbnail(thumbnail_url: str | None, recipe_id: uuid.UUID) -> str | None:
    if not thumbnail_url or not settings.r2_configured:
        return thumbnail_url

    from api.services import r2

    try:
        copied_url = await asyncio.to_thread(r2.copy_image, thumbnail_url, str(recipe_id))
    except Exception as exc:
        report_service_failure("image_copy", error=exc)
        raise HTTPException(status_code=502, detail="Could not copy the recipe photo")
    return copied_url or thumbnail_url


@router.post("/{recipe_id}/duplicate", response_model=RecipeOut, status_code=201)
async def duplicate_recipe(
    recipe_id: uuid.UUID,
    body: RecipeDuplicateRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", min_length=1, max_length=128),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    active_household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    user_id = user.id
    household_id = active_household_id
    if idempotency_key:
        existing = await _existing_duplicate(session, user_id, idempotency_key)
        if existing is not None:
            return await _duplicate_out(session, existing, user, household_id)

    target_household_id = active_household_id
    if body and body.household_id and body.household_id != active_household_id:
        _require_member_of(await _user_household_ids(session, user_id), body.household_id)
        target_household_id = body.household_id

    source = await session.scalar(
        select(Recipe).where(
            Recipe.id == recipe_id,
            or_(Recipe.author_id == user_id, _recipe_filter(active_household_id)),
        )
    )
    if source is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    title = body.title if body and body.title else f"{source.title} (copy)"
    duplicate = build_recipe_copy(source, user_id, title)
    sanitize_recipe(duplicate)
    session.add(duplicate)
    await session.flush()

    if idempotency_key:
        session.add(RecipeDuplication(user_id=user_id, idempotency_key=idempotency_key, recipe_id=duplicate.id))
        try:
            await session.flush()
        except IntegrityError:
            # A concurrent retry with the same key won the race; return its copy.
            await session.rollback()
            existing = await _existing_duplicate(session, user_id, idempotency_key)
            if existing is None:
                raise
            return await _duplicate_out(session, existing, user, household_id)

    duplicate.thumbnail_url = await _copied_thumbnail(source.thumbnail_url, duplicate.id)
    await _link_recipe_to_household(session, duplicate.id, target_household_id)
    await ensure_allergen_checks(session, [duplicate.id])
    await queue_recipe_embedding(session, duplicate)
    await session.commit()
    await session.refresh(duplicate)

    scope = get_scope_key("recipes", user_id, target_household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(duplicate.id)})

    return await ai_consent.mask_recipe(session, _build_recipe_out(
        duplicate, set(), [target_household_id], await _viewer_allergens(session, user, target_household_id)
    ))
