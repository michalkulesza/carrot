import asyncio
import logging
from collections.abc import Iterable

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.models import Recipe
from api.services import r2
from api.services.monitoring import report_service_failure

log = logging.getLogger(__name__)


async def delete_unreferenced_thumbnail(session: AsyncSession, url: str | None) -> None:
    """Delete an uploaded R2 thumbnail once no recipe row points at it.

    thumbnail_url is client-settable and copies (household leave, public save, CSV import) share
    the original's URL, so the URL alone never proves ownership. Call only after the change that
    dropped the URL is committed: a deleted photo cannot be rolled back. Never raises for a failed
    check; the photo is then kept.
    """
    if not url or not settings.r2_configured or r2.thumbnail_key(url) is None:
        return
    try:
        # The savepoint keeps the caller's session usable when the check fails.
        async with session.begin_nested():
            referenced = await session.scalar(select(exists().where(Recipe.thumbnail_url == url)))
    except Exception as exc:
        log.warning("Thumbnail reference check failed: %s", type(exc).__name__)
        report_service_failure("thumbnail_reference_check", error=exc)
        return
    if not referenced:
        asyncio.create_task(asyncio.to_thread(r2.delete_image, url))


async def delete_unreferenced_thumbnails(session: AsyncSession, urls: Iterable[str]) -> None:
    """delete_unreferenced_thumbnail for several URLs; the same call-after-commit rule applies."""
    for url in urls:
        await delete_unreferenced_thumbnail(session, url)
