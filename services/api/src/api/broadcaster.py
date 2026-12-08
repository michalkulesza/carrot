"""
In-memory pub/sub broadcaster for Shopping List real-time updates.

Single-worker design: asyncio queues + an in-memory presence registry.
To scale to multiple workers, swap internals for Postgres LISTEN/NOTIFY
or Redis pub/sub — the interface (subscribe/unsubscribe/publish/presence)
stays identical so routes never change.
"""
import asyncio
import uuid
from datetime import datetime, timedelta, timezone

PRESENCE_TTL_SECONDS = 15
EXPIRY_GRACE_SECONDS = 0.5  # expiry check runs this long after the TTL
_COLORS = [
    "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4",
    "#FFEAA7", "#DDA0DD", "#98D8C8", "#F7DC6F",
]


def _user_color(user_id: uuid.UUID) -> str:
    h = int(str(user_id).replace("-", ""), 16)
    return _COLORS[h % len(_COLORS)]


class Broadcaster:
    def __init__(self) -> None:
        self._subs: dict[str, set[asyncio.Queue]] = {}
        self._presence: dict[str, dict[str, dict]] = {}
        # One pending expiry check per (scope, user_id).
        self._expiry_handles: dict[tuple[str, str], asyncio.TimerHandle] = {}
        # Strong refs so fire-and-forget expiry tasks are not garbage collected mid-flight.
        self._tasks: set[asyncio.Task] = set()

    # ── pub/sub ──────────────────────────────────────────────────────────────

    async def subscribe(self, scope: str) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue()
        self._subs.setdefault(scope, set()).add(q)
        return q

    def unsubscribe(self, scope: str, q: asyncio.Queue) -> None:
        self._subs.get(scope, set()).discard(q)

    async def publish(self, scope: str, event: dict) -> None:
        for q in list(self._subs.get(scope, [])):
            await q.put(event)

    # ── presence ─────────────────────────────────────────────────────────────

    def set_presence(
        self,
        scope: str,
        user_id: uuid.UUID,
        nickname: str,
        item_id: uuid.UUID | None,
    ) -> None:
        entry = {
            "user_id": str(user_id),
            "nickname": nickname,
            "color": _user_color(user_id),
            "item_id": str(item_id) if item_id else None,
            "expires_at": datetime.now(tz=timezone.utc)
            + timedelta(seconds=PRESENCE_TTL_SECONDS),
        }
        self._presence.setdefault(scope, {})[str(user_id)] = entry
        self._schedule_expiry(scope, str(user_id))

    def clear_presence(self, scope: str, user_id: uuid.UUID) -> None:
        bucket = self._presence.get(scope)
        if bucket is not None:
            bucket.pop(str(user_id), None)
            if not bucket:
                del self._presence[scope]
        self._cancel_expiry((scope, str(user_id)))

    def _cancel_expiry(self, key: tuple[str, str]) -> None:
        handle = self._expiry_handles.pop(key, None)
        if handle is not None:
            handle.cancel()

    def _schedule_expiry(self, scope: str, user_key: str) -> None:
        """Broadcast presence shortly after this entry's TTL unless it was refreshed or cleared."""
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            return  # no event loop (sync caller): lazy pruning in get_presence still applies
        key = (scope, user_key)
        self._cancel_expiry(key)
        self._expiry_handles[key] = loop.call_later(
            PRESENCE_TTL_SECONDS + EXPIRY_GRACE_SECONDS,
            lambda: self._spawn_expiry_check(loop, scope, user_key),
        )

    def _spawn_expiry_check(self, loop: asyncio.AbstractEventLoop, scope: str, user_key: str) -> None:
        task = loop.create_task(self._publish_if_expired(scope, user_key))
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _publish_if_expired(self, scope: str, user_key: str) -> None:
        self._expiry_handles.pop((scope, user_key), None)
        entry = self._presence.get(scope, {}).get(user_key)
        # A firing handle is only cancelled/replaced by clear/set_presence, so a missing
        # entry means get_presence pruned it quietly and the expiry still needs broadcasting.
        if entry is not None and entry["expires_at"] >= datetime.now(tz=timezone.utc):
            return
        await self.publish(scope, {"type": "presence", "users": self.get_presence(scope)})

    def get_presence(self, scope: str) -> list[dict]:
        now = datetime.now(tz=timezone.utc)
        bucket = self._presence.get(scope, {})
        stale = [uid for uid, p in list(bucket.items()) if p["expires_at"] < now]
        for uid in stale:
            del bucket[uid]
        if scope in self._presence and not bucket:
            del self._presence[scope]
        return [
            {k: v for k, v in p.items() if k != "expires_at"}
            for p in bucket.values()
        ]

    def is_locked_by_other(
        self, scope: str, item_id: uuid.UUID, requesting_user_id: uuid.UUID
    ) -> bool:
        """True if another user currently holds an edit-presence lock on item_id."""
        for p in self.get_presence(scope):
            if p["item_id"] == str(item_id) and p["user_id"] != str(requesting_user_id):
                return True
        return False


broadcaster = Broadcaster()
