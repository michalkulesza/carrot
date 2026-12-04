import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, delete, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import Recipe, user_recipe_favourites_table
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.recipe_queries import _recipe_filter

router = APIRouter()


@router.post("/{recipe_id}/favourite")
async def toggle_favourite(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    result = await session.execute(
        select(Recipe).where(_recipe_filter(household_id), Recipe.id == recipe_id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    existing = await session.execute(
        select(user_recipe_favourites_table).where(
            and_(
                user_recipe_favourites_table.c.user_id == user.id,
                user_recipe_favourites_table.c.recipe_id == recipe_id,
            )
        )
    )
    if existing.one_or_none() is not None:
        await session.execute(
            delete(user_recipe_favourites_table).where(
                and_(
                    user_recipe_favourites_table.c.user_id == user.id,
                    user_recipe_favourites_table.c.recipe_id == recipe_id,
                )
            )
        )
        is_favourite = False
    else:
        await session.execute(
            insert(user_recipe_favourites_table).values(user_id=user.id, recipe_id=recipe_id)
        )
        is_favourite = True

    await session.commit()
    return {"is_favourite": is_favourite}
