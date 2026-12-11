import argparse
import asyncio
from datetime import timezone

from sqlalchemy import select

from api.database import async_session_maker
from api.models import ShoppingListItem
from api.services.shopping_item_events import record_shopping_events


def _utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


async def main(apply: bool) -> None:
    async with async_session_maker() as session:
        items = (await session.execute(select(ShoppingListItem))).scalars().all()
        added = bought = 0
        for item in items:
            added += 1
            bought += 1 if item.completed else 0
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
        print(f"{'Wrote' if apply else 'Would write'} up to {added} 'added' and {bought} 'bought' events (existing ones skipped)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed shopping_item_events from existing shopping list rows.")
    parser.add_argument("--apply", action="store_true", help="Write changes to the database")
    args = parser.parse_args()
    asyncio.run(main(args.apply))
