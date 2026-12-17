import asyncio
import json
import uuid

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from starlette.background import BackgroundTask
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.routes.context import get_active_household_id
from api.stream_guard import StreamGuard
from api.users import User, current_active_user
from api.services.shopping_list import shopping_list_scope, shopping_list_snapshot


router = APIRouter()


# NOTE: /stream must be defined before /{item_id}
@router.get("/stream")
async def stream_shopping_list(
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    scope = shopping_list_scope(user.id, household_id)
    initial_items = await shopping_list_snapshot(session, user.id, household_id)
    initial_presence = broadcaster.get_presence(scope)
    guard = StreamGuard.acquire(user.id, household_id, user.token_version)
    # This is a long-lived SSE connection — release the DB connection back to
    # the pool now instead of holding it for the stream's entire lifetime
    # (otherwise a handful of open shopping-list screens exhausts the pool).
    await session.close()

    async def event_gen():
        yield f"data: {json.dumps({'type': 'list_snapshot', 'items': initial_items})}\n\n"
        yield f"data: {json.dumps({'type': 'presence', 'users': initial_presence})}\n\n"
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
