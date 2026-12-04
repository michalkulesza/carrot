import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipeSourceEvidence
from api.routes.context import get_active_household_id
from api.services.recipe_queries import _recipe_filter

router = APIRouter()


@router.get("/{recipe_id}/source")
async def get_recipe_source_evidence(
    recipe_id: uuid.UUID,
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    recipe = await session.scalar(select(Recipe.id).where(_recipe_filter(household_id), Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    evidence = await session.get(RecipeSourceEvidence, recipe_id)
    if evidence is None:
        return {"schema_version": 1, "evidence": [], "trace": []}
    return {"schema_version": evidence.schema_version, "evidence": evidence.evidence, "trace": evidence.trace}
