import time

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import PublicRecipeOut
from api.rate_limit import limiter
from api.services import ai_consent
from api.routes.public_recipes.common import (
    _active_share,
    _lookup_keys,
    _throttle_public_lookup,
    _thumbnail_proxy_url,
)

router = APIRouter()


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
