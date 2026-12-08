"""Atomic attempt counting and single-use consumption for emailed verification codes.

Both operations are single SQL statements, so concurrent guesses are each counted
and the attempt cap cannot be exceeded, and a correct code cannot be redeemed twice.
Works for any model with `id` and `attempts` columns (VerificationCode, PendingSignup).
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

MAX_CODE_ATTEMPTS = 5


async def record_failed_attempt(session: AsyncSession, model: Any, row_id: uuid.UUID) -> int | None:
    """Atomically count a wrong guess. Returns the new attempt count, or None if the cap
    was already reached (or the code is gone)."""
    result = await session.execute(
        update(model)
        .where(model.id == row_id, model.attempts < MAX_CODE_ATTEMPTS)
        .values(attempts=model.attempts + 1)
        .returning(model.attempts)
    )
    return result.scalar_one_or_none()


async def consume_code(session: AsyncSession, model: Any, row_id: uuid.UUID) -> bool:
    """Atomically delete a code that still has attempts left. True only for the one
    caller that actually removed it."""
    result = await session.execute(
        delete(model)
        .where(model.id == row_id, model.attempts < MAX_CODE_ATTEMPTS)
        .returning(model.id)
    )
    return result.scalar_one_or_none() is not None
