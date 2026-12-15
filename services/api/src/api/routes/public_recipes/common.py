import time
from datetime import datetime

from fastapi import HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.models import Recipe, RecipePublicShare
from api.rate_limit import Limit, client_ip, enforce_rate_limit, limiter
from api.routes.proxy import signed_proxy_path

NO_STORE = {"Cache-Control": "no-store"}

# Unauthenticated token lookups, per client IP: generous for real viewers and link-preview
# crawlers, but unknown tokens (enumeration/scraping) get a much tighter budget.
PUBLIC_LOOKUP_LIMITS = (Limit(60, 60),)
PUBLIC_MISS_LIMITS = (Limit(10, 60),)


def _lookup_keys(request: Request) -> tuple[str, str]:
    ip = client_ip(request)
    return f"public-share:lookup:{ip}", f"public-share:miss:{ip}"


async def _throttle_public_lookup(request: Request, response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"
    lookup_key, miss_key = _lookup_keys(request)
    now = time.monotonic()
    if limiter.retry_after(miss_key, PUBLIC_MISS_LIMITS, now) is not None:
        wait = limiter.retry_after(miss_key, PUBLIC_MISS_LIMITS, now)
        raise HTTPException(status_code=429, detail="Too many requests", headers={**NO_STORE, "Retry-After": str(wait)})
    enforce_rate_limit((lookup_key, PUBLIC_LOOKUP_LIMITS), detail="Too many requests", headers=NO_STORE)


def _unavailable() -> HTTPException:
    return HTTPException(status_code=404, detail="Recipe unavailable", headers=NO_STORE)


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


def _thumbnail_proxy_url(thumbnail_url: str | None, expires_at: datetime) -> str | None:
    if not thumbnail_url or (settings.r2_public_url and thumbnail_url.startswith(settings.r2_public_url)):
        return None
    return signed_proxy_path(thumbnail_url, expires_at)
