from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, RecipeOut
from api.users import User, current_active_user
from api.services import ai_consent
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _not_awaiting_children
from api.routes.recipes.common import _get_favourite_ids, _viewer_allergens

router = APIRouter()


@router.get("/mine", response_model=list[RecipeOut])
async def list_my_recipes(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[RecipeOut]:
    result = await session.execute(
        select(Recipe)
        .where(Recipe.author_id == user.id, _not_awaiting_children())
        .order_by(Recipe.created_at.desc(), Recipe.id.desc())
    )
    recipes = result.scalars().all()
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user)
    return await ai_consent.mask_recipes(session, [
        _build_recipe_out(r, favourite_ids, household_ids_map.get(r.id), viewer_allergens)
        for r in recipes
    ])
