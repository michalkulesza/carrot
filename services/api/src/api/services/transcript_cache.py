"""Postgres transcript cache; manual purge: DELETE FROM transcript_cache WHERE platform=... AND video_id=...."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Protocol

from sqlalchemy.dialects.postgresql import insert

from api import database
from api.config import settings
from api.models import TranscriptCache
from api.services.extraction_v2.sources import (
    GEMINI_PROVENANCE, TranscriptionProvider, TranscriptionRequest, TranscriptProvenance,
)
from api.services.video_identity import VideoIdentity

log = logging.getLogger(__name__)

_MAX_AUDIO_SECONDS = 600


class TranscriptStoreProtocol(Protocol):
    async def get(self, identity: VideoIdentity) -> TranscriptCache | None: ...

    async def put(
        self, identity: VideoIdentity, transcript: str, *,
        source: str, model: str | None, language: str | None, audio_seconds: int | None,
    ) -> None: ...


class TranscriptStore:
    async def get(self, identity: VideoIdentity) -> TranscriptCache | None:
        async with database.async_session_maker() as session:
            row = await session.get(TranscriptCache, (identity.platform, identity.video_id))
            if row is None or _is_expired(row):
                return None
            return row

    async def put(
        self, identity: VideoIdentity, transcript: str, *,
        source: str, model: str | None, language: str | None, audio_seconds: int | None,
    ) -> None:
        values = {
            "platform": identity.platform, "video_id": identity.video_id, "transcript": transcript,
            "source": source, "model": model, "language": language, "audio_seconds": audio_seconds,
        }
        statement = insert(TranscriptCache).values(**values)
        if settings.transcript_cache_ttl_days is None:
            statement = statement.on_conflict_do_nothing(index_elements=["platform", "video_id"])
        else:
            now = datetime.now(timezone.utc)
            cutoff = now - timedelta(days=settings.transcript_cache_ttl_days)
            replacement = {key: value for key, value in values.items() if key not in {"platform", "video_id"}}
            statement = statement.on_conflict_do_update(
                index_elements=["platform", "video_id"],
                set_={**replacement, "created_at": now},
                where=TranscriptCache.created_at < cutoff,
            )
        async with database.async_session_maker() as session:
            await session.execute(statement)
            await session.commit()


def _is_expired(row: TranscriptCache) -> bool:
    ttl_days = settings.transcript_cache_ttl_days
    if ttl_days is None:
        return False
    return row.created_at < datetime.now(timezone.utc) - timedelta(days=ttl_days)


class CachedTranscriptionProvider:
    def __init__(self, inner: TranscriptionProvider, store: TranscriptStoreProtocol) -> None:
        self._inner = inner
        self._store = store

    async def transcribe(self, request: TranscriptionRequest) -> str:
        identity = request.identity
        if identity is None:
            return await self._inner.transcribe(request)

        cached = await self._read(identity)
        if cached is not None:
            log.info("event=transcript_cache_hit platform=%s video_id=%s", identity.platform, identity.video_id)
            return cached

        with_provenance = getattr(self._inner, "transcribe_with_provenance", None)
        if with_provenance is None:
            transcript, provenance = await self._inner.transcribe(request), GEMINI_PROVENANCE
        else:
            transcript, provenance = await with_provenance(request)
        await self._write(identity, transcript, provenance, request)
        return transcript

    async def _read(self, identity: VideoIdentity) -> str | None:
        try:
            row = await self._store.get(identity)
        except Exception:
            log.warning("event=transcript_cache_read_failed", exc_info=True)
            return None
        if row is None or not row.transcript.strip():
            return None
        return row.transcript

    async def _write(
        self, identity: VideoIdentity, transcript: str, provenance: TranscriptProvenance, request: TranscriptionRequest,
    ) -> None:
        if not transcript.strip():
            return
        audio_seconds = min(request.duration_ms // 1000, _MAX_AUDIO_SECONDS) if request.duration_ms else None
        try:
            await self._store.put(
                identity, transcript, source=provenance.source, model=provenance.model,
                language=provenance.language, audio_seconds=audio_seconds,
            )
        except Exception:
            log.warning("event=transcript_cache_write_failed", exc_info=True)
