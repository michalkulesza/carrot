import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe
from api.routes.context import get_active_household_id
from api.services.monitoring import report_service_failure
from api.constants import ALLERGENS
from api.services import allergen_substitutes
from api.services.allergen_keys import analysis_text, flag_at
from api.services import ai_consent
from api.showcase_limits import AI_BUCKET
from api.user_limits import SUBSTITUTES, user_quota
from api.users import User, current_active_user
from api.services.recipe_queries import _recipe_filter

router = APIRouter()
log = logging.getLogger(__name__)


class SubstituteRequest(BaseModel):
    component: int = Field(ge=0)
    line: int = Field(ge=0)
    avoid: list[str] = Field(min_length=1, max_length=len(ALLERGENS))


class SubstituteResponse(BaseModel):
    substitute: str


@router.post("/{recipe_id}/substitutes", response_model=SubstituteResponse, dependencies=[Depends(ai_consent.require_ai_consent), Depends(user_quota(SUBSTITUTES, AI_BUCKET))])
async def suggest_substitute(
    recipe_id: uuid.UUID,
    body: SubstituteRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> SubstituteResponse:
    unknown = set(body.avoid) - set(ALLERGENS)
    if unknown:
        raise HTTPException(status_code=422, detail="invalid_allergen")

    recipe = await session.scalar(
        select(Recipe).where(Recipe.id == recipe_id, or_(Recipe.author_id == user.id, _recipe_filter(household_id)))
    )
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    components = recipe.components or []
    ingredients = components[body.component].get("ingredients") or [] if body.component < len(components) else []
    if body.line >= len(ingredients):
        raise HTTPException(status_code=404, detail="Ingredient not found")

    flag = flag_at(components[body.component], body.line)
    line = analysis_text(ingredients[body.line], flag)
    try:
        substitute = await allergen_substitutes.get_substitute(session, line, body.avoid)
        await session.commit()
    except Exception as error:
        log.warning("substitute_suggestion_failed error=%s", type(error).__name__)
        report_service_failure("allergen_substitute", error=error)
        raise HTTPException(status_code=502, detail="substitute_unavailable")
    if substitute is None:
        raise HTTPException(status_code=404, detail="no_substitute")
    return SubstituteResponse(substitute=substitute)
