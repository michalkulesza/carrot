import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, RecipeOut
from api.routes.context import get_active_household_id, get_scope_key
from api.users import User, current_active_user
from api.services import ai_consent
from api.services.recipe_queries import _build_recipe_out
from api.routes.recipes.common import _recipe_write_filter, _viewer_allergens

router = APIRouter()


@router.delete("/{recipe_id}/issues/{issue_code}", response_model=RecipeOut)
async def dismiss_recipe_issue(
    recipe_id: uuid.UUID,
    issue_code: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    allowed = {"MISSING_INGREDIENTS", "MISSING_INSTRUCTIONS"}
    if issue_code not in allowed:
        raise HTTPException(status_code=422, detail="invalid_issue_code")
    recipe = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)).with_for_update())
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    recipe.issue_codes = [issue for issue in (recipe.issue_codes or []) if issue != issue_code]
    await session.commit()
    await session.refresh(recipe)
    await broadcaster.publish(get_scope_key("recipes", user.id, household_id), {"type": "recipe_changed", "id": str(recipe.id)})
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, viewer_allergens=await _viewer_allergens(session, user, household_id)))
