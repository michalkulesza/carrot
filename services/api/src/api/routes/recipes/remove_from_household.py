import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import HouseholdMember, recipe_households_table
from api.routes.context import get_scope_key
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnails
from api.users import User, current_active_user

router = APIRouter()


@router.delete("/{recipe_id}/households/{household_id}", status_code=204)
async def remove_recipe_from_household(
    recipe_id: uuid.UUID,
    household_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    membership = await session.execute(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user.id,
        )
    )
    if membership.scalar_one_or_none() is None:
        raise HTTPException(status_code=403, detail="Not a member of this household")

    result = await session.execute(
        delete(recipe_households_table).where(
            recipe_households_table.c.recipe_id == recipe_id,
            recipe_households_table.c.household_id == household_id,
        )
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Recipe not found in this household")

    thumbnail_urls = await delete_orphan_recipes(session, [recipe_id])
    await session.commit()

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})

    await delete_unreferenced_thumbnails(session, thumbnail_urls)
