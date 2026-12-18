"""Shared pieces of the /api/users/me account endpoints: re-authentication, emailed action codes
and their rate limits.

Sensitive actions (change email, set a password, delete the account) never trust the session
alone, since a stolen cookie or token would otherwise be enough to take the account over. They
re-authenticate with the current password, or, for accounts without a usable password (Google,
Apple, email-code sign-up), with a fresh code emailed to the address on file.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
import uuid
from datetime import datetime, timedelta

from fastapi import Depends, HTTPException, Request, status
from fastapi_users.password import PasswordHelperProtocol
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.code_flow_limits import CODE_REQUEST_PER_IP, CODE_VERIFY_PER_IP, DAY, HOUR, MINUTE, RATE_LIMITED_DETAIL
from api.models import AccountActionCode, UserPreferences
from api.rate_limit import Limit, client_ip, enforce_rate_limit, limiter
from api.services.code_attempts import MAX_CODE_ATTEMPTS, consume_code, record_failed_attempt
from api.users import SHOWCASE_EMAIL, User, current_active_user

PURPOSE_EMAIL_CHANGE = "email_change"  # sent to the new address, pinned to it via target_email
PURPOSE_EMAIL_CHANGE_CURRENT = "email_change_current"  # sent to the current address
PURPOSE_PASSWORD_SET = "password_set"
PURPOSE_ACCOUNT_DELETE = "account_delete"
PURPOSE_APPLE_LINK = "apple_link"

CODE_LIFETIME = timedelta(minutes=15)
RESEND_COOLDOWN = timedelta(seconds=60)

# Per signed-in user, on top of the per-IP limits shared with the sign-in code flows.
ACCOUNT_CODE_REQUEST_PER_USER = (Limit(6, HOUR), Limit(15, DAY))
ACCOUNT_CODE_VERIFY_PER_USER = (Limit(20, 15 * MINUTE), Limit(60, DAY))
# Wrong current-password guesses per user, so a stolen session can't brute-force the password.
REAUTH_FAILURE_LIMITS = (Limit(10, 15 * MINUTE),)


def forbid_showcase(user: User) -> None:
    if user.email == SHOWCASE_EMAIL:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="SHOWCASE_ACCOUNT_PROTECTED")


async def limit_account_code_request(request: Request, user: User = Depends(current_active_user)) -> None:
    enforce_rate_limit(
        (f"account-code-request:ip:{client_ip(request)}", CODE_REQUEST_PER_IP),
        (f"account-code-request:user:{user.id}", ACCOUNT_CODE_REQUEST_PER_USER),
        detail=RATE_LIMITED_DETAIL,
    )


async def limit_account_code_verify(request: Request, user: User = Depends(current_active_user)) -> None:
    enforce_rate_limit(
        (f"account-code-verify:ip:{client_ip(request)}", CODE_VERIFY_PER_IP),
        (f"account-code-verify:user:{user.id}", ACCOUNT_CODE_VERIFY_PER_USER),
        detail=RATE_LIMITED_DETAIL,
    )


def verify_current_password(user: User, password: str | None, password_helper: PasswordHelperProtocol) -> None:
    """Raises unless `password` is the user's current password. Wrong guesses are counted per user.
    Uses 400, not 401: a 401 makes the clients treat the session as expired and sign out."""
    key = f"account-reauth:failures:{user.id}"
    wait = limiter.retry_after(key, REAUTH_FAILURE_LIMITS, time.monotonic())
    if wait is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=RATE_LIMITED_DETAIL,
            headers={"Retry-After": str(wait)},
        )
    if not password:
        raise HTTPException(status_code=400, detail="CURRENT_PASSWORD_REQUIRED")
    verified, _ = password_helper.verify_and_update(password, user.hashed_password)
    if not verified:
        limiter.record(key, time.monotonic())
        raise HTTPException(status_code=400, detail="CURRENT_PASSWORD_INVALID")


def _hash_code(code: str) -> str:
    return hashlib.sha256(code.strip().encode()).hexdigest()


async def issue_code(
    session: AsyncSession,
    user_id: uuid.UUID,
    purpose: str,
    target_email: str | None = None,
) -> str | None:
    """Stores a fresh code (replacing any earlier one) and returns it for emailing, or None while
    a still-usable code was sent less than a minute ago."""
    result = await session.execute(
        select(AccountActionCode).where(AccountActionCode.user_id == user_id, AccountActionCode.purpose == purpose)
    )
    latest = result.scalar_one_or_none()
    now = datetime.utcnow()
    if (
        latest is not None
        and latest.expires_at > now
        and latest.attempts < MAX_CODE_ATTEMPTS
        and latest.created_at + RESEND_COOLDOWN > now
    ):
        return None

    await session.execute(
        delete(AccountActionCode).where(AccountActionCode.user_id == user_id, AccountActionCode.purpose == purpose)
    )
    code = "".join(secrets.choice("0123456789") for _ in range(6))
    session.add(
        AccountActionCode(
            user_id=user_id,
            purpose=purpose,
            target_email=target_email,
            code_hash=_hash_code(code),
            expires_at=now + CODE_LIFETIME,
        )
    )
    await session.commit()
    return code


async def load_code(
    session: AsyncSession,
    user_id: uuid.UUID,
    purpose: str,
    target_email: str | None = None,
) -> AccountActionCode | None:
    query = select(AccountActionCode).where(
        AccountActionCode.user_id == user_id, AccountActionCode.purpose == purpose
    )
    if target_email is not None:
        query = query.where(AccountActionCode.target_email == target_email)
    return (await session.execute(query)).scalar_one_or_none()


async def check_code(session: AsyncSession, row: AccountActionCode | None, code: str | None) -> AccountActionCode:
    """Validates a submitted code without using it up. A wrong guess is counted (and committed) so
    the attempt cap holds even when the surrounding transaction is rolled back."""
    if row is None or not code:
        raise HTTPException(status_code=400, detail="ACCOUNT_CODE_INVALID")
    if row.expires_at <= datetime.utcnow():
        raise HTTPException(status_code=400, detail="ACCOUNT_CODE_EXPIRED")
    if row.attempts >= MAX_CODE_ATTEMPTS:
        raise HTTPException(status_code=400, detail="ACCOUNT_CODE_TOO_MANY_ATTEMPTS")
    if not hmac.compare_digest(_hash_code(code), row.code_hash):
        attempts = await record_failed_attempt(session, AccountActionCode, row.id)
        await session.commit()
        if attempts is None or attempts >= MAX_CODE_ATTEMPTS:
            raise HTTPException(status_code=400, detail="ACCOUNT_CODE_TOO_MANY_ATTEMPTS")
        raise HTTPException(status_code=400, detail="ACCOUNT_CODE_INVALID")
    return row


async def use_up_code(session: AsyncSession, row: AccountActionCode) -> None:
    """Single use: only one concurrent correct submission redeems the code. Not committed here, so a
    failure later in the action rolls the code back along with it."""
    if not await consume_code(session, AccountActionCode, row.id):
        await session.rollback()
        raise HTTPException(status_code=400, detail="ACCOUNT_CODE_INVALID")


async def reauthenticate(
    session: AsyncSession,
    user: User,
    password_helper: PasswordHelperProtocol,
    *,
    purpose: str,
    current_password: str | None,
    code: str | None,
) -> None:
    """Current password for accounts that have one, otherwise the emailed `purpose` code."""
    if user.has_password:
        verify_current_password(user, current_password, password_helper)
        return
    row = await check_code(session, await load_code(session, user.id, purpose), code)
    await use_up_code(session, row)


async def user_language(session: AsyncSession, user_id: uuid.UUID, fallback: str | None = None) -> str | None:
    language = await session.scalar(select(UserPreferences.language).where(UserPreferences.user_id == user_id))
    return language or fallback
