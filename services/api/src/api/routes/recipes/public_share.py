import uuid
from datetime import datetime, timedelta
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.models import Recipe, RecipePublicShare, RecipePublicShareOut
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.routes.recipes.common import _recipe_write_filter

router = APIRouter()


_PUBLIC_SHARE_LIFETIME = timedelta(days=7)


def _public_share_token() -> str:
    return secrets.token_urlsafe(32)


@router.post("/{recipe_id}/public-share", response_model=RecipePublicShareOut)
async def create_public_share(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipePublicShareOut:
    recipe = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    now = datetime.utcnow()
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:recipe_id))"), {"recipe_id": str(recipe_id)})
    share = await session.scalar(select(RecipePublicShare).where(RecipePublicShare.recipe_id == recipe_id).with_for_update())
    if share is None:
        token = _public_share_token()
        while await session.scalar(select(RecipePublicShare.id).where(RecipePublicShare.token == token)):
            token = _public_share_token()
        share = RecipePublicShare(recipe_id=recipe_id, token=token, created_at=now, expires_at=now + _PUBLIC_SHARE_LIFETIME)
        session.add(share)
    elif share.expires_at <= now:
        token = _public_share_token()
        while await session.scalar(select(RecipePublicShare.id).where(RecipePublicShare.token == token)):
            token = _public_share_token()
        share.token = token
        share.created_at = now
        share.expires_at = now + _PUBLIC_SHARE_LIFETIME

    await session.commit()
    return RecipePublicShareOut(url=f"{settings.public_web_url.rstrip('/')}/r/{share.token}", expires_at=share.expires_at)


@router.delete("/{recipe_id}/public-share", status_code=204)
async def revoke_public_share(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    """Stop sharing: idempotent, 204 whether or not a link existed."""
    recipe_id_ok = await session.scalar(select(Recipe.id).where(_recipe_write_filter(household_id, recipe_id)))
    if recipe_id_ok is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:recipe_id))"), {"recipe_id": str(recipe_id)})
    await session.execute(delete(RecipePublicShare).where(RecipePublicShare.recipe_id == recipe_id))
    await session.commit()
