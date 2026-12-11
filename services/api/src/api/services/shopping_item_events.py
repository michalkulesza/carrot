import uuid
from collections.abc import Iterable
from datetime import datetime

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import ShoppingCategory, ShoppingItemEvent, ShoppingListItem
from api.shopping_item_names import display_name, name_key


async def record_shopping_events(
    session: AsyncSession,
    *,
    household_id: uuid.UUID,
    user_id: uuid.UUID,
    items: Iterable[ShoppingListItem],
    kind: str,
    created_at: datetime | None = None,
) -> None:
    """Append 'added'/'bought' events; (item_id, kind) is unique so replays are no-ops."""
    rows = []
    for item in items:
        key = name_key(item.text)
        if not key:
            continue
        row = {
            "id": uuid.uuid4(),
            "household_id": household_id,
            "user_id": user_id,
            "item_id": item.id,
            "name_key": key,
            "display_name": display_name(item.text),
            "category": ShoppingCategory(item.category).value,
            "kind": kind,
        }
        if created_at is not None:
            row["created_at"] = created_at
        rows.append(row)
    if not rows:
        return
    await session.execute(
        pg_insert(ShoppingItemEvent)
        .values(rows)
        .on_conflict_do_nothing(index_elements=["item_id", "kind"])
    )
