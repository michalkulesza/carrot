import asyncio

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.models import Recipe
from api.services import r2


async def delete_unreferenced_thumbnail(session: AsyncSession, url: str | None) -> None:
    """Delete an uploaded R2 thumbnail once no recipe row points at it.

    thumbnail_url is client-settable and copies (household leave, public save, CSV import) share
    the original's URL, so the URL alone never proves ownership. Call after the row that dropped
    the URL has been flushed or committed.
    """
    if not url or not settings.r2_configured or r2.thumbnail_key(url) is None:
        return
    if await session.scalar(select(exists().where(Recipe.thumbnail_url == url))):
        return
    asyncio.create_task(asyncio.to_thread(r2.delete_image, url))
