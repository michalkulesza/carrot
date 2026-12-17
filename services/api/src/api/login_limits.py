"""Brute-force limits for email/password login (cookie and JWT routes), every account.

- Per client IP: every attempt counts.
- Per (IP, username): only failed attempts count (recorded from UserManager.authenticate),
  so a correct password after a few typos still gets in, and an attacker can only lock
  themselves out, not the real owner connecting from another IP.
- Per username alone: a looser cap on failures from anywhere, to slow distributed guessing.
  (Trade-off: a botnet can still lock a victim out for up to an hour after 50 failures.)

The showcase account is exempt from the per-username failure lock: its password is
public, so locking it would only let anyone shut recruiters out. It has its own caps
in showcase_limits.py. Uses the shared in-process limiter (see api.rate_limit).
"""

import time
from contextvars import ContextVar

from fastapi import HTTPException, Request, status

from api.rate_limit import Limit, client_ip, enforce_rate_limit, limiter

LOGIN_IP_LIMITS = (Limit(10, 15 * 60), Limit(50, 24 * 60 * 60))
LOGIN_FAILURE_LIMITS = (Limit(10, 15 * 60),)  # per (IP, username)
LOGIN_FAILURE_GLOBAL_LIMITS = (Limit(50, 60 * 60),)  # per username, any IP
RATE_LIMITED_DETAIL = "TOO_MANY_REQUESTS"

# Duplicated from api.users (which imports this module) to avoid a circular import.
SHOWCASE_USERNAME = "showcase@demo.com"


# authenticate() has no request, so the guard (same task as the route) leaves the client IP here.
_login_ip: ContextVar[str | None] = ContextVar("login_ip", default=None)


def _failure_keys(username: str, ip: str | None) -> list[tuple[str, tuple[Limit, ...]]]:
    normalized = username.strip().lower()
    if not normalized or normalized == SHOWCASE_USERNAME:
        return []
    keys = [(f"login:failures:user:{normalized}", LOGIN_FAILURE_GLOBAL_LIMITS)]
    if ip is not None:
        keys.append((f"login:failures:ip:{ip}:user:{normalized}", LOGIN_FAILURE_LIMITS))
    return keys


async def login_guard(request: Request) -> None:
    """Router dependency for the fastapi-users login routes (form field `username`)."""
    if not request.url.path.endswith("/login"):
        return
    ip = client_ip(request)
    _login_ip.set(ip)
    enforce_rate_limit((f"login:ip:{ip}", LOGIN_IP_LIMITS), detail=RATE_LIMITED_DETAIL)
    username = (await request.form()).get("username")
    if not isinstance(username, str):
        return
    # Check only: failures are recorded by record_login_failure after a wrong password.
    now = time.monotonic()
    waits = [limiter.retry_after(key, limits, now) for key, limits in _failure_keys(username, ip)]
    blocking = [wait for wait in waits if wait is not None]
    if blocking:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=RATE_LIMITED_DETAIL,
            headers={"Retry-After": str(max(blocking))},
        )


def record_login_failure(username: str) -> None:
    now = time.monotonic()
    for key, limits in _failure_keys(username, _login_ip.get()):
        limiter.record(key, now, max(limit.window_seconds for limit in limits))
