import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipeOut
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services import ai_consent
from api.services.recipe_queries import (
    _build_recipe_out,
    _get_household_ids_map,
    _not_awaiting_children,
    _recipe_filter,
)
from api.routes.recipes.common import _get_favourite_ids, _viewer_allergens

router = APIRouter()

MAX_PAGE_SIZE = 500
# Hard ceiling on the unpaginated response so one account cannot make the API serialize an unbounded list.
UNPAGINATED_CAP = 5000


@router.get("", response_model=list[RecipeOut])
async def list_recipes(
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    statement = (
        select(Recipe)
        .where(_recipe_filter(household_id), _not_awaiting_children())
        .order_by(Recipe.created_at.desc(), Recipe.id.desc())
        .offset(offset)
        .limit(limit if limit is not None else UNPAGINATED_CAP)
    )
    result = await session.execute(statement)
    recipes = result.scalars().all()
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipes(session, [
        _build_recipe_out(r, favourite_ids, household_ids_map.get(r.id), viewer_allergens)
        for r in recipes
    ])
