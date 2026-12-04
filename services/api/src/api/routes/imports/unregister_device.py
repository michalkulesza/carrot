from fastapi import APIRouter, Depends
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import DeviceSubscription
from api.users import User, current_active_user


router = APIRouter()
devices_router = APIRouter()


@devices_router.delete("/devices/{installation_id}", status_code=204)
@router.delete("/devices/{installation_id}", status_code=204)
async def unregister_device_subscription(installation_id: str, user: User = Depends(current_active_user), session: AsyncSession = Depends(get_async_session)) -> None:
    await session.execute(delete(DeviceSubscription).where(DeviceSubscription.user_id == user.id, DeviceSubscription.installation_id == installation_id))
    await session.commit()
