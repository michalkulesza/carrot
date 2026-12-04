import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import ShoppingListItem, ShoppingListItemOut
from api.routes.context import get_active_household_id
from api.users import User, current_active_user
from api.services.shopping_list import _scope_filter


router = APIRouter()


@router.get("", response_model=list[ShoppingListItemOut])
async def list_items(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[ShoppingListItemOut]:
    result = await session.execute(
        select(ShoppingListItem)
        .where(_scope_filter(user.id, household_id))
        .order_by(
            ShoppingListItem.completed.asc(),
            ShoppingListItem.category.asc(),
            ShoppingListItem.position.asc(),
            ShoppingListItem.created_at.asc(),
            ShoppingListItem.id.asc(),
        )
    )
    return [ShoppingListItemOut.model_validate(i) for i in result.scalars().all()]
