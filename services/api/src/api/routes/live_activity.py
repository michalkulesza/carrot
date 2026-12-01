from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import LiveActivitySchedule, LiveActivityScheduleUpsert
from api.services.live_activity import build_schedule_rows
from api.users import User, current_active_user

router = APIRouter(tags=["live-activity"])


@router.put("/live-activity", status_code=204)
async def put_live_activity_schedule(
    body: LiveActivityScheduleUpsert,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    await session.execute(
        delete(LiveActivitySchedule).where(
            LiveActivitySchedule.user_id == user.id,
            LiveActivitySchedule.installation_id == body.installation_id,
        )
    )
    session.add_all(build_schedule_rows(user.id, body))
    await session.commit()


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
