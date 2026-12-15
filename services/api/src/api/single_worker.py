"""Startup guard for the API's hard single-process requirement.

Presence, SSE fan-out and the rate limiters live in process memory, so running more
than one uvicorn worker silently breaks them. See docs/api-single-worker.md.
"""

import logging
import os

logger = logging.getLogger(__name__)

_WORKER_ENV_VARS = ("WEB_CONCURRENCY", "UVICORN_WORKERS")


def detect_worker_count(environ: dict[str, str] | None = None) -> int:
    """Highest worker count requested through the env vars uvicorn honours (1 if unset/invalid)."""
    env = os.environ if environ is None else environ
    counts = [1]
    for name in _WORKER_ENV_VARS:
        try:
            counts.append(int(env.get(name, "1")))
        except ValueError:
            continue
    return max(counts)


def warn_if_multi_worker(environ: dict[str, str] | None = None) -> bool:
    """Log a loud error when more than one worker is configured. Returns True if it did."""
    workers = detect_worker_count(environ)
    if workers <= 1:
        return False
    logger.error(
        "API configured with %d workers, but it requires exactly ONE: join-code rate limiting, "
        "rate limits, shopping-list presence and SSE fan-out are in-process memory and will be "
        "per-worker (limits multiplied, presence/live updates split). Run with --workers 1 or "
        "move that state to a shared store first. See docs/api-single-worker.md.",
        workers,
    )
    return True
