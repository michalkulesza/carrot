import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import ShoppingListItem
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter, shopping_list_scope, shopping_list_snapshot


router = APIRouter()


# NOTE: /completed must be defined before /{item_id}
@router.delete("/completed", status_code=204)
async def clear_completed(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .where(ShoppingListItem.completed.is_(True))
    )
    for item in result.scalars().all():
        await session.delete(item)
    await session.commit()

    scope = shopping_list_scope(user.id, household_id)
    items_snap = await shopping_list_snapshot(session, user.id, household_id)
    await broadcaster.publish(scope, {"type": "list_snapshot", "items": items_snap})
