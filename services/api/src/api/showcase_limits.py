"""Rate limits for the public showcase account (showcase@demo.com / "showcase").

Its password is published on the showcase site on purpose, so instead of a secret
we cap what anyone holding it can do: login attempts, and the features that cost
money or heavy resources (imports → Gemini/ScrapeCreators/renderer, semantic
search → Gemini embeddings, substitutes → Gemini, uploads → R2 + AI rechecks).

Uses api.rate_limit's in-process sliding windows: limits are per API process
and reset on restart (prod runs a single uvicorn process, no Redis).
"""

from dataclasses import dataclass

from fastapi import Depends, Request

from api.rate_limit import Limit, client_ip, enforce_rate_limit
from api.users import SHOWCASE_EMAIL, User, current_active_user


@dataclass(frozen=True)
class BucketLimits:
    per_ip: tuple[Limit, ...]
    per_account: tuple[Limit, ...]


HOUR = 60 * 60
DAY = 24 * HOUR
WEEK = 7 * DAY

LOGIN_BUCKET = "login"
IMPORT_BUCKET = "import"
AI_BUCKET = "ai"
UPLOAD_BUCKET = "upload"

# per_account is shared by every visitor of the showcase account, so it is generous
# enough for real recruiters yet bounds the worst-case daily spend.
BUCKETS: dict[str, BucketLimits] = {
    LOGIN_BUCKET: BucketLimits(per_ip=(Limit(10, 15 * 60),), per_account=(Limit(200, HOUR),)),
    IMPORT_BUCKET: BucketLimits(per_ip=(Limit(50, WEEK),), per_account=(Limit(30, DAY),)),
    AI_BUCKET: BucketLimits(per_ip=(Limit(30, 10 * 60),), per_account=(Limit(500, DAY),)),
    UPLOAD_BUCKET: BucketLimits(per_ip=(Limit(10, HOUR),), per_account=(Limit(50, DAY),)),
}


def enforce(bucket: str, request: Request) -> None:
    """Count one showcase action in `bucket` per client IP and account-wide; 429 + Retry-After when over."""
    limits = BUCKETS[bucket]
    enforce_rate_limit(
        (f"showcase:{bucket}:ip:{client_ip(request)}", limits.per_ip),
        (f"showcase:{bucket}:account", limits.per_account),
        detail="showcase_rate_limited",
    )


def is_showcase(user: User) -> bool:
    return user.email == SHOWCASE_EMAIL


def enforce_for_user(bucket: str, request: Request, user: User) -> None:
    if is_showcase(user):
        enforce(bucket, request)


def showcase_quota(bucket: str):
    """Route dependency: caps the showcase account's use of a costly endpoint; no-op for everyone else."""

    async def dependency(request: Request, user: User = Depends(current_active_user)) -> None:
        enforce_for_user(bucket, request, user)

    return dependency


async def showcase_login_guard(request: Request) -> None:
    """Router dependency for the fastapi-users login routes (form field `username`)."""
    if not request.url.path.endswith("/login"):
        return
    form = await request.form()
    username = form.get("username")
    if isinstance(username, str) and username.strip().lower() == SHOWCASE_EMAIL:
        enforce(LOGIN_BUCKET, request)
