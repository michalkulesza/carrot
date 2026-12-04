from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import DeviceSubscription, DeviceSubscriptionCreate
from api.users import User, current_active_user


router = APIRouter()
devices_router = APIRouter()


@devices_router.put("/devices", status_code=204)
@router.put("/devices", status_code=204)
async def register_device_subscription(body: DeviceSubscriptionCreate, user: User = Depends(current_active_user), session: AsyncSession = Depends(get_async_session)) -> None:
    subscription = await session.scalar(select(DeviceSubscription).where(DeviceSubscription.user_id == user.id, DeviceSubscription.installation_id == body.installation_id))
    if subscription is None:
        session.add(DeviceSubscription(user_id=user.id, installation_id=body.installation_id, token=body.token))
    else:
        subscription.token = body.token
        subscription.updated_at = datetime.utcnow()
    await session.commit()
