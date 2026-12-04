from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import RecipeHouseholdsMoveRequest, recipe_households_table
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


@router.post("/households/move", status_code=204)
async def move_recipes_to_household(
    body: RecipeHouseholdsMoveRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    if body.from_household_id == body.to_household_id:
        raise HTTPException(status_code=400, detail="Source and target household are the same")

    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    member_household_ids = await _user_household_ids(session, user.id)
    _require_member_of(member_household_ids, body.from_household_id, body.to_household_id)
    await _require_accessible_recipes(session, recipe_ids, user.id, member_household_ids)

    affected_household_ids = await _affected_household_ids(
        session, recipe_ids, body.from_household_id, body.to_household_id
    )
    await _link_recipes_to_household(session, recipe_ids, body.to_household_id)
    # Meal-plan entries in the source household are intentionally kept.
    await session.execute(
        delete(recipe_households_table).where(
            recipe_households_table.c.recipe_id.in_(recipe_ids),
            recipe_households_table.c.household_id == body.from_household_id,
        )
    )
    await session.flush()
    await ensure_allergen_checks(session, recipe_ids)
    await session.commit()

    await _publish_recipes_changed(user.id, affected_household_ids, recipe_ids)
