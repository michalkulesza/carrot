from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import Recipe, RecipePublicShare


def _unavailable() -> HTTPException:
    return HTTPException(status_code=404, detail="Recipe unavailable")


async def _active_share(session: AsyncSession, token: str, lock: bool = False) -> tuple[RecipePublicShare, Recipe]:
    statement = select(RecipePublicShare, Recipe).join(Recipe, Recipe.id == RecipePublicShare.recipe_id).where(
        RecipePublicShare.token == token,
        RecipePublicShare.expires_at > datetime.utcnow(),
    )
    if lock:
        statement = statement.with_for_update()
    result = await session.execute(statement)
    row = result.one_or_none()
    if row is None:
        raise _unavailable()
    return row
