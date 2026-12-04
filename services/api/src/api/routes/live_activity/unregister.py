from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import LiveActivitySchedule
from api.users import User, current_active_user

router = APIRouter()


@router.delete("/live-activity", status_code=204)
async def delete_live_activity_schedule(
    installation_id: str = Query(min_length=1, max_length=255),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    await session.execute(
        delete(LiveActivitySchedule).where(
            LiveActivitySchedule.user_id == user.id,
            LiveActivitySchedule.installation_id == installation_id,
        )
    )
    await session.commit()
