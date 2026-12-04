import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.models import ShoppingListItem, ShoppingListItemOut
from api.routes.context import get_scope_key


def _scope_filter(user_id: uuid.UUID, household_id: uuid.UUID):
    return ShoppingListItem.household_id == household_id


def shopping_list_scope(user_id: uuid.UUID, household_id: uuid.UUID) -> str:
    return get_scope_key("shopping-list", user_id, household_id)


async def shopping_list_snapshot(
    session: AsyncSession, user_id: uuid.UUID, household_id: uuid.UUID
) -> list[dict]:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user_id, household_id))
        .order_by(
            ShoppingListItem.completed.asc(),
            ShoppingListItem.category.asc(),
            ShoppingListItem.position.asc(),
            ShoppingListItem.created_at.asc(),
            ShoppingListItem.id.asc(),
        )
    )
    return [
        ShoppingListItemOut.model_validate(i).model_dump(mode="json")
        for i in result.scalars().all()
    ]
