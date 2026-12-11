"""Backfill: seed `shopping_item_events` from existing shopping list rows so "Buy again" has history.

Each row becomes an 'added' event (at `created_at`) and, if completed, a 'bought' event (at `updated_at`). Events are
unique per (item_id, kind) and written with ON CONFLICT DO NOTHING, so it never double-counts events the live add/tick
endpoints already recorded, and it is safe to run repeatedly or from several API processes at once.

It runs automatically in the background on API startup (`run_automatic_backfill`, started from `lifespan`) until the
`shopping_item_events_v1` marker in `data_migrations` is set. Items are processed in small batches with a pause
between them. A failure or restart mid-way leaves the marker unset, so it simply runs again.

`scripts/backfill_shopping_item_events.py` shares `backfill_shopping_item_events` for dry runs and debugging.
"""

import asyncio
import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

from sqlalchemy import select

from api.database import async_session_maker
from api.models import ShoppingListItem
from api.services import data_migrations
from api.services.shopping_item_events import record_shopping_events

log = logging.getLogger(__name__)

MIGRATION_NAME = "shopping_item_events_v1"
BATCH_SIZE = 500
BATCH_PAUSE_SECONDS = 0.5


@dataclass
class BackfillReport:
    items: int = 0
    bought: int = 0


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


async def backfill_shopping_item_events(
    apply: bool = True, batch_size: int = BATCH_SIZE, batch_pause: float = 0,
) -> BackfillReport:
    """Seed events for every shopping list item, `batch_size` per transaction with `batch_pause` seconds between."""
    report = BackfillReport()
    last_id: uuid.UUID | None = None
    while True:
        if last_id is not None and apply:
            await asyncio.sleep(batch_pause)
        async with async_session_maker() as session:
            query = select(ShoppingListItem).order_by(ShoppingListItem.id).limit(batch_size)
            if last_id is not None:
                query = query.where(ShoppingListItem.id > last_id)
            items = list((await session.execute(query)).scalars())
            if not items:
                break
            for item in items:
                report.items += 1
                report.bought += 1 if item.completed else 0
                if not apply:
                    continue
                await record_shopping_events(
                    session, household_id=item.household_id, user_id=item.user_id,
                    items=[item], kind="added", created_at=_utc(item.created_at),
                )
                if item.completed:
                    await record_shopping_events(
                        session, household_id=item.household_id, user_id=item.user_id,
                        items=[item], kind="bought", created_at=_utc(item.updated_at),
                    )
            if apply:
                await session.commit()
            last_id = items[-1].id
        log.info("Shopping events backfill: %d items processed", report.items)
    log.info(
        "%sUp to %d 'added' and %d 'bought' events (existing ones skipped)",
        "Dry run: " if not apply else "", report.items, report.bought,
    )
    return report


async def run_automatic_backfill(batch_size: int = BATCH_SIZE, batch_pause: float = BATCH_PAUSE_SECONDS) -> None:
    """Run the backfill unless already marked done, then mark it done.

    Cancellation propagates and leaves the run unmarked, so the next startup runs it again.
    """
    try:
        if await data_migrations.is_done(MIGRATION_NAME):
            return
        log.info("Shopping events backfill: starting")
        await backfill_shopping_item_events(batch_size=batch_size, batch_pause=batch_pause)
        await data_migrations.mark_done(MIGRATION_NAME)
        log.info("Shopping events backfill: finished")
    except Exception:
        log.exception("Shopping events backfill failed; it will run again on the next startup")
