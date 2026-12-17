import json
import uuid

from fastapi import APIRouter, Depends, Header
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.import_event_notifier import import_event_notifier
from api.routes.context import get_active_household_id
from api.stream_guard import StreamGuard
from api.users import User, current_active_user
from api.services.import_jobs import import_jobs_snapshot, poll_import_events, resume_cursor


router = APIRouter()


@router.get("/jobs/events")
async def import_job_events(
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    watermark, snapshot = await import_jobs_snapshot(session, household_id, user.id)
    await session.commit()
    await session.close()
    guard = StreamGuard.acquire(user.id, household_id, user.token_version)

    cursor = resume_cursor(last_event_id, watermark)

    async def generate():
        nonlocal cursor
        try:
            yield f"id: {watermark}\nevent: import_jobs.snapshot\ndata: {json.dumps({'jobs': snapshot})}\n\n"
            while not await guard.should_close():
                generation = import_event_notifier.generation
                cursor, events = await poll_import_events(household_id, user.id, cursor)
                if events:
                    for event_id, event_type, payload in events:
                        yield f"id: {event_id}\nevent: {event_type}\ndata: {json.dumps(payload, default=str)}\n\n"
                    continue
                yield ": heartbeat\n\n"
                await import_event_notifier.wait(generation, timeout=15.0)
        finally:
            guard.release()

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        background=BackgroundTask(guard.release),
    )
