from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import LiveActivitySchedule, LiveActivityScheduleUpsert
from api.services.live_activity import build_schedule_rows
from api.users import User, current_active_user

router = APIRouter()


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
