"""Brute-force limits for email/password login (cookie and JWT routes), every account.

- Per client IP: every attempt counts.
- Per username: only failed attempts count (recorded from UserManager.authenticate),
  so a correct password after a few typos still gets in.

The showcase account is exempt from the per-username failure lock: its password is
public, so locking it would only let anyone shut recruiters out. It has its own caps
in showcase_limits.py. Uses the shared in-process limiter (see api.rate_limit).
"""

import time

from fastapi import HTTPException, Request, status

from api.rate_limit import Limit, client_ip, enforce_rate_limit, limiter

LOGIN_IP_LIMITS = (Limit(10, 15 * 60), Limit(50, 24 * 60 * 60))
LOGIN_FAILURE_LIMITS = (Limit(10, 15 * 60),)
RATE_LIMITED_DETAIL = "TOO_MANY_REQUESTS"

# Duplicated from api.users (which imports this module) to avoid a circular import.
SHOWCASE_USERNAME = "showcase@demo.com"


def _failure_key(username: str) -> str | None:
    normalized = username.strip().lower()
    if not normalized or normalized == SHOWCASE_USERNAME:
        return None
    return f"login:failures:{normalized}"


async def login_guard(request: Request) -> None:
    """Router dependency for the fastapi-users login routes (form field `username`)."""
    if not request.url.path.endswith("/login"):
        return
    enforce_rate_limit((f"login:ip:{client_ip(request)}", LOGIN_IP_LIMITS), detail=RATE_LIMITED_DETAIL)
    username = (await request.form()).get("username")
    key = _failure_key(username) if isinstance(username, str) else None
    if key is None:
        return
    # Check only: failures are recorded by record_login_failure after a wrong password.
    wait = limiter.retry_after(key, LOGIN_FAILURE_LIMITS, time.monotonic())
    if wait is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=RATE_LIMITED_DETAIL,
            headers={"Retry-After": str(wait)},
        )


def record_login_failure(username: str) -> None:
    key = _failure_key(username)
    if key is not None:
        limiter.record(key, time.monotonic())
