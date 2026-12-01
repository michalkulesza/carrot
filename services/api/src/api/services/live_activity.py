from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timedelta, timezone
from itertools import groupby
from typing import Any

from sqlalchemy import delete, select

from api.database import async_session_maker
from api.models import LiveActivitySchedule, LiveActivityScheduleUpsert
from api.services import apns
from api.services.apns import PushResult
from api.services.monitoring import job_sentry_scope, report_service_failure

log = logging.getLogger(__name__)

_APPLE_REFERENCE_UNIX_OFFSET = 978307200
_MAX_PAYLOAD_BYTES = 4096
_POLL_INTERVAL_SECONDS = 1
_EXPIRATION_DELAY = timedelta(hours=8)
_RETRY_WINDOW = timedelta(minutes=2)


def _unix_seconds(dt: datetime) -> int:
    return int(dt.replace(tzinfo=timezone.utc).timestamp())


def apple_reference_seconds(dt: datetime) -> float:
    return dt.replace(tzinfo=timezone.utc).timestamp() - _APPLE_REFERENCE_UNIX_OFFSET


def from_apple_reference_seconds(seconds: float) -> datetime:
    return datetime.fromtimestamp(seconds + _APPLE_REFERENCE_UNIX_OFFSET, tz=timezone.utc).replace(tzinfo=None)


def build_schedule_rows(user_id: uuid.UUID, body: LiveActivityScheduleUpsert, now: datetime | None = None) -> list[LiveActivitySchedule]:
    now = now or datetime.utcnow()
    snapshot = body.content_state.model_dump(mode="json", exclude_none=True)

    rows = []
    for timer in body.content_state.timers:
        if timer.status != "running" or timer.endDate is None:
            continue

        end_at = from_apple_reference_seconds(timer.endDate)
        if end_at <= now:
            continue

        rows.append(
            LiveActivitySchedule(
                user_id=user_id,
                installation_id=body.installation_id,
                activity_token=body.activity_token,
                timer_id=timer.id,
                end_at=end_at,
                content_state=snapshot,
            )
        )
    return rows


def _is_done(timer: dict[str, Any], now_ref: float) -> bool:
    end = timer.get("endDate")
    return timer["status"] == "running" and end is not None and end <= now_ref


def _sort_timers(timers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    running = sorted((t for t in timers if t["status"] == "running"), key=lambda t: t["endDate"])
    paused = [t for t in timers if t["status"] != "running"]
    return running + paused


def _encoded_size(payload: dict[str, Any]) -> int:
    return len(json.dumps(payload).encode())


def _fit_to_limit(payload: dict[str, Any]) -> None:
    timers = payload["aps"]["content-state"]["timers"]
    while len(timers) > 1 and _encoded_size(payload) > _MAX_PAYLOAD_BYTES:
        timers.pop()


def build_push_payload(content_state: dict[str, Any], now: datetime) -> dict[str, Any]:
    now_ref = apple_reference_seconds(now)

    remaining = [dict(t) for t in content_state["timers"] if not _is_done(t, now_ref)]
    timers = _sort_timers(remaining)
    state = {**content_state, "timers": timers}

    aps: dict[str, Any] = {"timestamp": _unix_seconds(now), "content-state": state}
    if timers:
        aps["event"] = "update"
        running_ends = [t["endDate"] for t in timers if t["status"] == "running"]
        if running_ends:
            aps["stale-date"] = _unix_seconds(from_apple_reference_seconds(min(running_ends)))
    else:
        aps["event"] = "end"
        aps["dismissal-date"] = _unix_seconds(now)

    payload = {"aps": aps}
    _fit_to_limit(payload)
    return payload


async def apply_push_result(session: Any, rows: list[LiveActivitySchedule], result: PushResult, now: datetime) -> None:
    if result == PushResult.DEAD_TOKEN:
        first = rows[0]
        await session.execute(
            delete(LiveActivitySchedule).where(
                LiveActivitySchedule.user_id == first.user_id,
                LiveActivitySchedule.installation_id == first.installation_id,
            )
        )
        return

    for row in rows:
        if result in (PushResult.SENT, PushResult.SKIPPED) or row.end_at < now - _RETRY_WINDOW:
            row.sent_at = now


async def _send_group(session: Any, rows: list[LiveActivitySchedule], now: datetime) -> None:
    payload = build_push_payload(rows[0].content_state, now)
    expiration = _unix_seconds(now + _EXPIRATION_DELAY)

    result = await apns.send_live_activity(rows[0].activity_token, payload, expiration=expiration)
    await apply_push_result(session, rows, result, now)


async def deliver_due_activities() -> None:
    now = datetime.utcnow()

    async with async_session_maker() as session:
        due = (
            await session.scalars(
                select(LiveActivitySchedule)
                .where(LiveActivitySchedule.sent_at.is_(None), LiveActivitySchedule.end_at <= now)
                .order_by(LiveActivitySchedule.user_id, LiveActivitySchedule.installation_id)
                .with_for_update(skip_locked=True)
            )
        ).all()

        for _, group in groupby(due, key=lambda r: (r.user_id, r.installation_id)):
            await _send_group(session, list(group), now)

        await session.commit()


async def live_activity_loop() -> None:
    while True:
        with job_sentry_scope("live_activity_push"):
            try:
                await deliver_due_activities()
            except Exception as error:
                log.warning("Live Activity push failed: %s", type(error).__name__)
                report_service_failure("live_activity_push", error=error)
        await asyncio.sleep(_POLL_INTERVAL_SECONDS)
