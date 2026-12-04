import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.recipe_queries import _recipe_filter

router = APIRouter()


@router.get("/stats")
async def recipe_stats(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    result = await session.execute(
        select(Recipe).where(_recipe_filter(household_id))
    )
    recipes = result.scalars().all()

    total = len(recipes)
    total_ingredients = sum(
        len(comp.get("ingredients", []))
        for r in recipes
        for comp in (r.components or [])
    )
    kcal_values = [r.kcal_per_serving for r in recipes if r.kcal_per_serving is not None]
    avg_kcal = round(sum(kcal_values) / len(kcal_values)) if kcal_values else None
    protein_values = [r.protein_per_serving for r in recipes if r.protein_per_serving is not None]
    avg_protein = round(sum(protein_values) / len(protein_values)) if protein_values else None
    fat_values = [r.fat_per_serving for r in recipes if r.fat_per_serving is not None]
    avg_fat = round(sum(fat_values) / len(fat_values)) if fat_values else None
    carbs_values = [r.carbs_per_serving for r in recipes if r.carbs_per_serving is not None]
    avg_carbs = round(sum(carbs_values) / len(carbs_values)) if carbs_values else None

    return {
        "total_recipes": total,
        "total_ingredients": total_ingredients,
        "avg_kcal": avg_kcal,
        "with_kcal": len(kcal_values),
        "avg_protein": avg_protein,
        "with_protein": len(protein_values),
        "avg_fat": avg_fat,
        "with_fat": len(fat_values),
        "avg_carbs": avg_carbs,
        "with_carbs": len(carbs_values),
    }
