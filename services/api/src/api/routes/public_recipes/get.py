from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import PublicRecipeOut
from api.routes.public_recipes.common import _active_share

router = APIRouter()


@router.get("/{token}", response_model=PublicRecipeOut)
async def get_public_recipe(token: str, session: AsyncSession = Depends(get_async_session)) -> PublicRecipeOut:
    _, recipe = await _active_share(session, token)
    return PublicRecipeOut(
        title=recipe.title, servings=recipe.servings, total_time_minutes=recipe.total_time_minutes,
        total_time_provenance=recipe.total_time_provenance or {"status": "unknown"},
        kcal_per_serving=recipe.kcal_per_serving,
        protein_per_serving=recipe.protein_per_serving,
        fat_per_serving=recipe.fat_per_serving,
        carbs_per_serving=recipe.carbs_per_serving,
        nutrition_provenance=recipe.nutrition_provenance or {},
        nutrition_status=recipe.nutrition_status or "unknown",
        allergen_status=recipe.allergen_status or "unknown", overview=recipe.overview, source_notes=recipe.source_notes,
        thumbnail_url=recipe.thumbnail_url,
        source_url=recipe.source_url, components=recipe.components, taxonomy=recipe.taxonomy,
    )
