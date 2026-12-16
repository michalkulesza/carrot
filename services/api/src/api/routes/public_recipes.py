import copy
import time
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.rate_limit import Limit, client_ip, enforce_rate_limit, limiter
from api.models import (
    PublicRecipeOut,
    PublicRecipeLibraryAddRequest,
    HouseholdMember,
    Recipe,
    RecipeOut,
    RecipePublicShare,
    RecipePublicShareLibraryAddition,
)
from api.routes.proxy import signed_proxy_path
from api.routes.recipes import _build_recipe_out, _get_household_ids_map, _link_recipe_to_household
from api.services import ai_consent
from api.services.embeddings import queue_recipe_embedding
from api.services.allergen_rechecks import active_allergens_for, ensure_allergen_checks
from api.users import User, current_active_user

NO_STORE = {"Cache-Control": "no-store"}

# Unauthenticated token lookups, per client IP: generous for real viewers and link-preview
# crawlers, but unknown tokens (enumeration/scraping) get a much tighter budget.
PUBLIC_LOOKUP_LIMITS = (Limit(60, 60),)
PUBLIC_MISS_LIMITS = (Limit(10, 60),)

router = APIRouter(prefix="/public/recipes", tags=["public recipes"])


def _lookup_keys(request: Request) -> tuple[str, str]:
    ip = client_ip(request)
    return f"public-share:lookup:{ip}", f"public-share:miss:{ip}"


async def _throttle_public_lookup(request: Request, response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    lookup_key, miss_key = _lookup_keys(request)
    now = time.monotonic()
    if limiter.retry_after(miss_key, PUBLIC_MISS_LIMITS, now) is not None:
        wait = limiter.retry_after(miss_key, PUBLIC_MISS_LIMITS, now)
        raise HTTPException(status_code=429, detail="Too many requests", headers={**NO_STORE, "Retry-After": str(wait)})
    enforce_rate_limit((lookup_key, PUBLIC_LOOKUP_LIMITS), detail="Too many requests", headers=NO_STORE)


def _unavailable() -> HTTPException:
    return HTTPException(status_code=404, detail="Recipe unavailable", headers=NO_STORE)


async def _active_share(session: AsyncSession, token: str, lock: bool = False) -> tuple[RecipePublicShare, Recipe]:
    statement = select(RecipePublicShare, Recipe).join(Recipe, Recipe.id == RecipePublicShare.recipe_id).where(
        RecipePublicShare.token == token,
        RecipePublicShare.expires_at > datetime.utcnow(),
    )
    if lock:
        statement = statement.with_for_update()
    result = await session.execute(statement)
    row = result.one_or_none()
    if row is None:
        raise _unavailable()
    return row


def _thumbnail_proxy_url(thumbnail_url: str | None, expires_at: datetime) -> str | None:
    if not thumbnail_url or (settings.r2_public_url and thumbnail_url.startswith(settings.r2_public_url)):
        return None
    return signed_proxy_path(thumbnail_url, expires_at)


@router.get("/{token}", response_model=PublicRecipeOut, dependencies=[Depends(_throttle_public_lookup)])
async def get_public_recipe(
    token: str, request: Request, session: AsyncSession = Depends(get_async_session),
) -> PublicRecipeOut:
    try:
        share, recipe = await _active_share(session, token)
    except HTTPException:
        # Unknown/expired token: charge the stricter per-IP miss budget.
        limiter.record(_lookup_keys(request)[1], time.monotonic())
        raise
    return PublicRecipeOut(
        title=recipe.title, servings=recipe.servings, total_time_minutes=recipe.total_time_minutes,
        total_time_provenance=recipe.total_time_provenance or {"status": "unknown"},
        kcal_per_serving=recipe.kcal_per_serving,
        protein_per_serving=recipe.protein_per_serving,
        fat_per_serving=recipe.fat_per_serving,
        carbs_per_serving=recipe.carbs_per_serving,
        nutrition_provenance=recipe.nutrition_provenance or {},
        nutrition_status=recipe.nutrition_status or "unknown",
        allergen_status=await ai_consent.display_allergen_status(session, recipe), overview=recipe.overview, source_notes=recipe.source_notes,
        thumbnail_url=recipe.thumbnail_url,
        thumbnail_proxy_url=_thumbnail_proxy_url(recipe.thumbnail_url, share.expires_at),
        source_url=recipe.source_url, components=recipe.components, taxonomy=recipe.taxonomy,
    )


@router.post("/{token}/add-to-library", response_model=RecipeOut)
async def add_public_recipe_to_library(
    token: str,
    body: PublicRecipeLibraryAddRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> RecipeOut:
    share, source = await _active_share(session, token, lock=True)
    addition = await session.scalar(select(RecipePublicShareLibraryAddition).where(
        RecipePublicShareLibraryAddition.public_share_id == share.id,
        RecipePublicShareLibraryAddition.user_id == user.id,
    ))
    if addition is not None:
        recipe = await session.get(Recipe, addition.recipe_id)
        if recipe is not None:
            household_ids_map = await _get_household_ids_map(session, [recipe.id])
            viewer_allergens = await active_allergens_for(session, user.id, user.active_household_id)
            return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens))

    membership = await session.scalar(select(HouseholdMember).where(
        HouseholdMember.household_id == body.household_id,
        HouseholdMember.user_id == user.id,
    ))
    if membership is None:
        raise HTTPException(status_code=403, detail="Not a member of that household")

    recipe = Recipe(
        author_id=user.id, title=source.title,
        servings=source.servings, total_time_minutes=source.total_time_minutes,
        kcal_per_serving=source.kcal_per_serving, protein_per_serving=source.protein_per_serving,
        fat_per_serving=source.fat_per_serving, carbs_per_serving=source.carbs_per_serving,
        nutrition_provenance=copy.deepcopy(source.nutrition_provenance),
        nutrition_status=source.nutrition_status,
        total_time_provenance=copy.deepcopy(source.total_time_provenance),
        allergen_status=source.allergen_status,
        allergens_complete=source.allergens_complete,
        overview=source.overview, source_notes=source.source_notes,
        thumbnail_url=source.thumbnail_url, creator_handle=None, source_url=source.source_url,
        notes=None, components=copy.deepcopy(source.components),
    )
    recipe.set_taxonomy(source.taxonomy)
    recipe.taxonomy_version = source.taxonomy_version
    session.add(recipe)
    await session.flush()
    await _link_recipe_to_household(session, recipe.id, body.household_id)
    session.add(RecipePublicShareLibraryAddition(public_share_id=share.id, user_id=user.id, recipe_id=recipe.id))
    await ensure_allergen_checks(session, [recipe.id])
    await queue_recipe_embedding(session, recipe)
    await session.commit()
    await session.refresh(recipe)
    viewer_allergens = await active_allergens_for(session, user.id, body.household_id)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=[body.household_id], viewer_allergens=viewer_allergens))
