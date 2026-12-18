"""Apple logins waiting for the person to choose between a new and an existing account.

The authorization code is exchanged when the login is stored (it dies after five minutes), and the
resulting refresh token, needed to revoke access when the account is deleted, is encrypted with a
key derived from the server secret and the pending token. Only the phone holds that token, so the
stored value can't be read from the database alone.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import logging
import secrets
import uuid
from datetime import datetime, timedelta

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.apple_verify import AppleIdentity
from api.config import settings
from api.database import async_session_maker
from api.models import PendingAppleLogin

logger = logging.getLogger(__name__)

PENDING_LOGIN_LIFETIME = timedelta(minutes=30)
CLEANUP_INTERVAL_SECONDS = 60 * 60
_KEY_CONTEXT = b"apple-pending-login:"


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _cipher(token: str) -> Fernet:
    key = hmac.new(settings.secret.encode(), _KEY_CONTEXT + token.encode(), hashlib.sha256).digest()
    return Fernet(base64.urlsafe_b64encode(key))


async def delete_expired(session: AsyncSession) -> None:
    """Not committed here: callers commit with their own work."""
    await session.execute(delete(PendingAppleLogin).where(PendingAppleLogin.expires_at <= datetime.utcnow()))


async def create_pending_login(
    session: AsyncSession, identity: AppleIdentity, full_name: str | None, refresh_token: str | None
) -> str:
    """Stores the login (replacing any earlier attempt of the same Apple ID) and returns the raw token."""
    token = secrets.token_urlsafe(32)
    now = datetime.utcnow()
    await delete_expired(session)
    values = {
        "token_hash": hash_token(token),
        "email": identity.email,
        "full_name": (full_name or "")[:50] or None,
        "refresh_token_encrypted": _cipher(token).encrypt(refresh_token.encode()).decode() if refresh_token else None,
        "expires_at": now + PENDING_LOGIN_LIFETIME,
        "created_at": now,
    }
    statement = insert(PendingAppleLogin).values(id=uuid.uuid4(), apple_sub=identity.sub, **values)
    update = {**values, "full_name": func.coalesce(statement.excluded.full_name, PendingAppleLogin.full_name)}
    # Apple sends the name only the first time, so a retry must not lose it.
    await session.execute(statement.on_conflict_do_update(index_elements=["apple_sub"], set_=update))
    await session.commit()
    return token


async def lock_pending_login(session: AsyncSession, token: str) -> PendingAppleLogin | None:
    """The unexpired row for `token`, locked until the transaction ends; callers delete it in that
    same transaction so it can be used once."""
    return (
        await session.execute(
            select(PendingAppleLogin)
            .where(PendingAppleLogin.token_hash == hash_token(token), PendingAppleLogin.expires_at > datetime.utcnow())
            .with_for_update()
        )
    ).scalar_one_or_none()


def decrypt_refresh_token(row: PendingAppleLogin, token: str) -> str | None:
    if not row.refresh_token_encrypted:
        return None
    try:
        return _cipher(token).decrypt(row.refresh_token_encrypted.encode()).decode()
    except InvalidToken:
        return None


async def cleanup_expired() -> None:
    async with async_session_maker() as session:
        await delete_expired(session)
        await session.commit()


async def run_cleanup(interval_seconds: float = CLEANUP_INTERVAL_SECONDS) -> None:
    while True:
        try:
            await cleanup_expired()
        except Exception:
            logger.exception("Deleting expired pending Apple logins failed")
        await asyncio.sleep(interval_seconds)
