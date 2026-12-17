"""Shared lifecycle guard for the long-lived SSE streams.

Every stream authenticates only at connect time, so each one holds a ``StreamGuard`` that
  * caps concurrent streams per user (in-process, 429 when exceeded),
  * re-checks every ``STREAM_RECHECK_SECONDS`` that the user still exists, is active, still has the
    token_version the stream was opened with, and is still a
    member of the household the stream is scoped to (short-lived DB session, never held open), and
  * can be kicked immediately via ``kick_user`` (e.g. account deletion).
A stream whose guard reports ``should_close()`` just ends; clients reconnect and are re-authorized.
"""
import asyncio
import time
import uuid

from fastapi import HTTPException
from sqlalchemy import select

from api import database
from api.models import HouseholdMember
from api.users import User

STREAM_RECHECK_SECONDS = 60.0
MAX_STREAMS_PER_USER = 10

_active: dict[uuid.UUID, set["StreamGuard"]] = {}


async def still_authorized(
    user_id: uuid.UUID, household_id: uuid.UUID, token_version: int | None = None,
) -> bool:
    async with database.async_session_maker() as session:
        row = (await session.execute(
            select(User.is_active, User.token_version).where(User.id == user_id)
        )).first()
        if row is None or not row.is_active:
            return False
        if token_version is not None and row.token_version != token_version:
            return False  # sessions were revoked (logout-all, password/email change) after this stream opened
        membership = await session.scalar(
            select(HouseholdMember.user_id).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.user_id == user_id,
            )
        )
        return membership is not None


class StreamGuard:
    def __init__(self, user_id: uuid.UUID, household_id: uuid.UUID, token_version: int | None = None) -> None:
        self.user_id = user_id
        self.household_id = household_id
        self.token_version = token_version
        self._kicked = asyncio.Event()
        self._released = False
        self._last_check = time.monotonic()

    @classmethod
    def acquire(
        cls, user_id: uuid.UUID, household_id: uuid.UUID, token_version: int | None = None,
    ) -> "StreamGuard":
        guards = _active.setdefault(user_id, set())
        if len(guards) >= MAX_STREAMS_PER_USER:
            raise HTTPException(status_code=429, detail="Too many open streams")
        guard = cls(user_id, household_id, token_version)
        guards.add(guard)
        return guard

    def release(self) -> None:
        """Idempotent; safe to call from both the generator's finally and a response background task."""
        if self._released:
            return
        self._released = True
        guards = _active.get(self.user_id)
        if guards is not None:
            guards.discard(self)
            if not guards:
                del _active[self.user_id]

    def kick(self) -> None:
        self._kicked.set()

    async def should_close(self) -> bool:
        if self._kicked.is_set():
            return True
        now = time.monotonic()
        if now - self._last_check < STREAM_RECHECK_SECONDS:
            return False
        self._last_check = now
        return not await still_authorized(self.user_id, self.household_id, self.token_version)


def kick_user(user_id: uuid.UUID, household_id: uuid.UUID | None = None) -> int:
    """Ends the user's open streams (only those scoped to ``household_id`` when given)."""
    kicked = 0
    for guard in list(_active.get(user_id, ())):
        if household_id is None or guard.household_id == household_id:
            guard.kick()
            kicked += 1
    return kicked
