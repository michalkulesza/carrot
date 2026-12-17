import asyncio
import json
import uuid

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.routes.context import get_active_household_id, get_scope_key
from api.stream_guard import StreamGuard
from api.users import User, current_active_user


router = APIRouter()


# NOTE: /stream must be defined before /{date_str}
@router.get("/stream")
async def stream_meal_plan(
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    guard = StreamGuard.acquire(user.id, household_id, user.token_version)
    scope = get_scope_key("meal-plan", user.id, household_id)
    # Long-lived SSE: return the DB connection now, or open streams exhaust the pool.
    await session.close()

    async def event_gen():
        q = await broadcaster.subscribe(scope)
        try:
            while True:
                if await request.is_disconnected() or await guard.should_close():
                    break
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"data: {json.dumps(event)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
        finally:
            broadcaster.unsubscribe(scope, q)
            guard.release()

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        background=BackgroundTask(guard.release),
    )
