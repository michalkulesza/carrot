"""Per-user (and per-IP) usage caps for costly endpoints, applied to every account.

Heavy but legitimate use (importing a batch of shared links, scrolling a big recipe grid,
searching as you type) stays well under these; they exist to bound runaway clients and
abuse of the paid backends (Gemini, ScrapeCreators, renderer, R2). The showcase account
keeps its own, stricter caps in showcase_limits.py, which are enforced on top.

All numbers live in LIMITS below. Counters come from api.rate_limit's in-process sliding
windows: per API process, reset on restart (prod runs one uvicorn process, no Redis). If
the API ever runs several workers, move the limiter to a shared store.
"""

from dataclasses import dataclass

from fastapi import Depends, Request

from api.rate_limit import Limit, client_ip, enforce_rate_limit
from api.showcase_limits import enforce_for_user as enforce_showcase
from api.users import User, current_active_user

MINUTE = 60
HOUR = 60 * MINUTE
DAY = 24 * HOUR


@dataclass(frozen=True)
class UserLimits:
    per_user: tuple[Limit, ...]
    per_ip: tuple[Limit, ...]


IMPORTS = "imports"
SEARCH = "search"
SUBSTITUTES = "substitutes"
UPLOADS = "uploads"
IMAGE_PROXY = "image_proxy"

LIMITS: dict[str, UserLimits] = {
    # Each job can cost a Gemini call plus scraping/rendering; a share-sheet batch of ~15 links is normal.
    IMPORTS: UserLimits(per_user=(Limit(20, MINUTE), Limit(100, DAY)), per_ip=(Limit(60, MINUTE), Limit(400, DAY))),
    # One embedding call per query.
    SEARCH: UserLimits(per_user=(Limit(60, MINUTE),), per_ip=(Limit(200, MINUTE),)),
    # One Gemini call per request.
    SUBSTITUTES: UserLimits(per_user=(Limit(30, MINUTE),), per_ip=(Limit(100, MINUTE),)),
    # R2 writes plus allergen/AI rechecks.
    UPLOADS: UserLimits(per_user=(Limit(30, HOUR), Limit(200, DAY)), per_ip=(Limit(100, HOUR), Limit(600, DAY))),
    # Grids load dozens of images at once; browsers cache them, so steady state is far lower.
    IMAGE_PROXY: UserLimits(per_user=(Limit(600, MINUTE),), per_ip=(Limit(1200, MINUTE),)),
}


def enforce_user_limits(name: str, request: Request, user_id: object | None) -> None:
    """Count one action in bucket `name` for the user (when known) and the client IP; 429 + Retry-After if over."""
    limits = LIMITS[name]
    keyed = [(f"user-limit:{name}:ip:{client_ip(request)}", limits.per_ip)]
    if user_id is not None:
        keyed.append((f"user-limit:{name}:user:{user_id}", limits.per_user))
    enforce_rate_limit(*keyed, detail="rate_limited")


def enforce_user_quota(name: str, request: Request, user: User, showcase_bucket: str | None = None) -> None:
    """General caps for every account, then the stricter showcase caps for the showcase account."""
    enforce_user_limits(name, request, user.id)
    if showcase_bucket is not None:
        enforce_showcase(showcase_bucket, request, user)


def user_quota(name: str, showcase_bucket: str | None = None):
    """Route dependency applying LIMITS[name] to the signed-in user (and showcase caps when given)."""

    async def dependency(request: Request, user: User = Depends(current_active_user)) -> None:
        enforce_user_quota(name, request, user, showcase_bucket)

    return dependency
