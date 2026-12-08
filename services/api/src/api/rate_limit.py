"""Generic in-process sliding-window rate limiter keyed by string (usually client IP).

Prod runs a single uvicorn process with no Redis, so counters are per process and
reset on restart (same trade-off as the join-code limiter in routes/households.py).

Usage:
    enforce_rate_limit((f"signup:ip:{client_ip(request)}", (Limit(5, 15 * 60),)))   # in a handler
    @router.post("/x", dependencies=[Depends(rate_limit("signup", Limit(5, 15 * 60)))])  # per-IP dependency
"""

import ipaddress
import math
import time
from collections import defaultdict, deque
from dataclasses import dataclass

from fastapi import HTTPException, Request, status


@dataclass(frozen=True)
class Limit:
    count: int
    window_seconds: int


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def retry_after(self, key: str, limits: tuple[Limit, ...], now: float) -> int | None:
        """Seconds until `key` may act again, or None while it is under every limit."""
        hits = self._hits.get(key)
        if not hits or not limits:
            return None
        longest = max(limit.window_seconds for limit in limits)
        while hits and now - hits[0] >= longest:
            hits.popleft()
        wait = 0.0
        for limit in limits:
            in_window = [hit for hit in hits if now - hit < limit.window_seconds]
            if len(in_window) >= limit.count:
                wait = max(wait, in_window[-limit.count] + limit.window_seconds - now)
        return max(1, math.ceil(wait)) if wait > 0 else None

    def record(self, key: str, now: float) -> None:
        self._hits[key].append(now)

    def reset(self) -> None:
        self._hits.clear()


limiter = SlidingWindowLimiter()


def _is_trusted_proxy(host: str | None) -> bool:
    # The API port is bound to 127.0.0.1 and only Caddy fronts it; from inside a
    # container that peer can appear as the (private) docker bridge gateway.
    try:
        address = ipaddress.ip_address(host or "")
    except ValueError:
        return False
    return address.is_loopback or address.is_private


def client_ip(request: Request) -> str:
    """Real client IP. Caddy overwrites X-Forwarded-For with the real peer, so its last entry
    is trustworthy, but only when the request came from the proxy; otherwise the header is spoofable."""
    peer = request.client.host if request.client else None
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and _is_trusted_proxy(peer):
        return forwarded.split(",")[-1].strip()
    return peer or "unknown"


def enforce_rate_limit(
    *keyed_limits: tuple[str, tuple[Limit, ...]],
    detail: str = "rate_limited",
    headers: dict[str, str] | None = None,
) -> None:
    """Count one hit against every (key, limits) pair; raise 429 with Retry-After if any is over.
    Rejected attempts are not recorded, so a blocked caller recovers on schedule."""
    now = time.monotonic()
    waits = [limiter.retry_after(key, limits, now) for key, limits in keyed_limits]
    blocking = [wait for wait in waits if wait is not None]
    if blocking:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=detail,
            headers={**(headers or {}), "Retry-After": str(max(blocking))},
        )
    for key, _ in keyed_limits:
        limiter.record(key, now)


def rate_limit(name: str, *limits: Limit, detail: str = "rate_limited"):
    """Route dependency limiting each client IP under `name`."""

    async def dependency(request: Request) -> None:
        enforce_rate_limit((f"{name}:ip:{client_ip(request)}", limits), detail=detail)

    return dependency
