"""Startup guard for the API's hard single-process requirement.

Rate limits, stream caps, presence and SSE fan-out live in process memory, so running more
than one uvicorn worker silently breaks them. This refuses to start instead. It reads the
worker count from the command line and env vars, so it cannot see separate replicas or
containers. See docs/api-single-worker.md.
"""

import os
import sys
from collections.abc import Mapping, Sequence

_WORKER_ENV_VARS = ("UVICORN_WORKERS", "WEB_CONCURRENCY")


def _parse_count(value: str | None) -> int | None:
    try:
        return int(value) if value else None
    except ValueError:
        return None


def _argv_workers(argv: Sequence[str]) -> int | None:
    """The last valid `--workers N` / `--workers=N` in argv."""
    found = None
    for i, arg in enumerate(argv):
        if arg == "--workers" and i + 1 < len(argv):
            value = _parse_count(argv[i + 1])
        elif arg.startswith("--workers="):
            value = _parse_count(arg.partition("=")[2])
        else:
            continue
        if value is not None:
            found = value
    return found


def detect_worker_count(argv: Sequence[str] | None = None, environ: Mapping[str, str] | None = None) -> int:
    """Worker count uvicorn will use: --workers, else UVICORN_WORKERS, else WEB_CONCURRENCY, else 1."""
    argv = sys.argv if argv is None else argv
    env = os.environ if environ is None else environ
    if "--reload" in argv:
        return 1  # uvicorn ignores workers when reloading
    candidates = [_argv_workers(argv), *(_parse_count(env.get(name)) for name in _WORKER_ENV_VARS)]
    return next((count for count in candidates if count is not None), 1)


def ensure_single_worker(argv: Sequence[str] | None = None, environ: Mapping[str, str] | None = None) -> None:
    """Raise when more than one worker is configured."""
    workers = detect_worker_count(argv, environ)
    if workers > 1:
        raise RuntimeError(
            f"API configured with {workers} workers, but it requires exactly one: login, code and "
            "usage rate limits and stream caps would multiply, revoked streams would stay open on "
            "other workers, and presence and live updates would split. Run with --workers 1 or move "
            "that state to a shared store first. See docs/api-single-worker.md."
        )
