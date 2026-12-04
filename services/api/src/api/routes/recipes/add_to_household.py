from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import RecipeHouseholdsAddRequest
from api.services.allergen_rechecks import ensure_allergen_checks
from api.users import User, current_active_user
from api.routes.recipes.common import (
    _affected_household_ids,
    _link_recipes_to_household,
    _publish_recipes_changed,
    _require_accessible_recipes,
    _require_member_of,
    _user_household_ids,
)

router = APIRouter()


@router.post("/households/add", status_code=204)
async def add_recipes_to_household(
    body: RecipeHouseholdsAddRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    member_household_ids = await _user_household_ids(session, user.id)
    _require_member_of(member_household_ids, body.household_id)
    await _require_accessible_recipes(session, recipe_ids, user.id, member_household_ids)

    affected_household_ids = await _affected_household_ids(session, recipe_ids, body.household_id)
    await _link_recipes_to_household(session, recipe_ids, body.household_id)
    await session.flush()
    await ensure_allergen_checks(session, recipe_ids)
    await session.commit()

    await _publish_recipes_changed(user.id, affected_household_ids, recipe_ids)
