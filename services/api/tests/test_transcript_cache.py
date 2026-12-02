import asyncio
import json
import os
from pathlib import Path
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from urllib.parse import urlsplit

import pytest
import pytest_asyncio
from sqlalchemy import func, select, text, update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from api import database
from api.services import gemini, transcription
from api.services.extraction_v2 import production, sources
from api.services.scraper import parse_scrapecreators_reel_response
from api.config import settings
from api.database import Base
from api.models import TranscriptCache
from api.services.extraction_v2.sources import TranscriptionRequest
from api.services.transcript_cache import CachedTranscriptionProvider, TranscriptStore
from api.services.video_identity import VideoIdentity

IDENTITY = VideoIdentity("instagram", "abc")


class FakeInner:
    def __init__(self, result="spoken words", error=None):
        self.calls = 0
        self.result = result
        self.error = error

    async def transcribe(self, request):
        self.calls += 1
        if self.error:
            raise self.error
        return self.result


class FakeStore:
    def __init__(self, get_error=None, put_error=None):
        self.rows = {}
        self.get_error = get_error
        self.put_error = put_error

    async def get(self, identity):
        if self.get_error:
            raise self.get_error
        return self.rows.get(identity)

    async def put(self, identity, transcript, *, source, model, language, audio_seconds):
        if self.put_error:
            raise self.put_error
        self.rows.setdefault(identity, SimpleNamespace(
            transcript=transcript, source=source, model=model, language=language, audio_seconds=audio_seconds,
        ))


def _request(identity=IDENTITY, duration_ms=None):
    return TranscriptionRequest(video_url="https://cdn.example.com/v.mp4", identity=identity, duration_ms=duration_ms)


@pytest.mark.asyncio
async def test_miss_calls_inner_once_and_stores_then_hit_skips_inner():
    inner, store = FakeInner(), FakeStore()
    provider = CachedTranscriptionProvider(inner, store)

    assert await provider.transcribe(_request(duration_ms=42_000)) == "spoken words"
    assert await provider.transcribe(_request()) == "spoken words"

    assert inner.calls == 1
    row = store.rows[IDENTITY]
    assert (row.source, row.model, row.language, row.audio_seconds) == ("gemini", "gemini-3.1-flash-lite", None, 42)


@pytest.mark.asyncio
async def test_audio_seconds_is_capped_at_ten_minutes():
    store = FakeStore()
    await CachedTranscriptionProvider(FakeInner(), store).transcribe(_request(duration_ms=3_600_000))

    assert store.rows[IDENTITY].audio_seconds == 600


@pytest.mark.asyncio
async def test_inner_failure_stores_nothing_and_reraises():
    inner, store = FakeInner(error=RuntimeError("boom")), FakeStore()

    with pytest.raises(RuntimeError):
        await CachedTranscriptionProvider(inner, store).transcribe(_request())

    assert store.rows == {}


@pytest.mark.asyncio
async def test_empty_transcript_is_not_stored():
    store = FakeStore()

    await CachedTranscriptionProvider(FakeInner(result="  "), store).transcribe(_request())

    assert store.rows == {}


@pytest.mark.asyncio
async def test_missing_identity_bypasses_store():
    inner, store = FakeInner(), FakeStore()
    provider = CachedTranscriptionProvider(inner, store)

    await provider.transcribe(_request(identity=None))
    await provider.transcribe(_request(identity=None))

    assert inner.calls == 2
    assert store.rows == {}


@pytest.mark.asyncio
async def test_store_errors_never_fail_transcription():
    inner = FakeInner()
    provider = CachedTranscriptionProvider(inner, FakeStore(get_error=ConnectionError("db"), put_error=ConnectionError("db")))

    assert await provider.transcribe(_request()) == "spoken words"
    assert inner.calls == 1


@pytest_asyncio.fixture
async def isolated_store(monkeypatch):
    database_url = os.getenv("CARROT_ISOLATED_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("requires an isolated disposable Postgres database")
    parsed = urlsplit(database_url)
    assert parsed.hostname in {"localhost", "127.0.0.1"}
    assert parsed.port != 5432
    assert parsed.path.lstrip("/").startswith("carrot_extraction_v2_test_")
    engine = create_async_engine(database_url)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as connection:
        await connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await connection.run_sync(Base.metadata.create_all)
        await connection.execute(text("DELETE FROM transcript_cache"))
    monkeypatch.setattr(database, "async_session_maker", maker)
    try:
        yield TranscriptStore(), maker
    finally:
        async with engine.begin() as connection:
            await connection.execute(text("DELETE FROM transcript_cache"))
        await engine.dispose()


async def _put(store, transcript="hello"):
    await store.put(IDENTITY, transcript, source="gemini", model="m", language=None, audio_seconds=5)


@pytest.mark.asyncio
async def test_concurrent_puts_for_same_key_leave_one_row(isolated_store):
    store, maker = isolated_store

    await asyncio.gather(*[_put(store, f"t{index}") for index in range(5)])

    async with maker() as session:
        count = await session.scalar(select(func.count()).select_from(TranscriptCache))
    assert count == 1
    assert (await store.get(IDENTITY)).transcript.startswith("t")


@pytest.mark.asyncio
async def test_ttl_treats_old_rows_as_miss_and_replaces_them(isolated_store, monkeypatch):
    store, maker = isolated_store
    monkeypatch.setattr(settings, "transcript_cache_ttl_days", 1)
    await _put(store, "old")

    assert (await store.get(IDENTITY)).transcript == "old"

    async with maker() as session:
        await session.execute(update(TranscriptCache).values(created_at=datetime.now(timezone.utc) - timedelta(days=2)))
        await session.commit()

    assert await store.get(IDENTITY) is None

    await _put(store, "new")

    assert (await store.get(IDENTITY)).transcript == "new"


@pytest.mark.asyncio
async def test_fresh_row_is_not_replaced_when_ttl_enabled(isolated_store, monkeypatch):
    store, _ = isolated_store
    monkeypatch.setattr(settings, "transcript_cache_ttl_days", 1)
    await _put(store, "first")

    await _put(store, "second")

    assert (await store.get(IDENTITY)).transcript == "first"


async def _safe():
    return True


@pytest.mark.asyncio
async def test_reimporting_same_instagram_url_transcribes_once(monkeypatch):
    captures = Path(__file__).parent / "captured-payloads"
    capture = json.loads((captures / "instagram-DavQuNhRKjI.json").read_text(encoding="utf-8"))
    audio_fixture = json.loads(
        (Path(__file__).parent / "fixtures/extraction_v2/audio_responses/instagram-DavQuNhRKjI.json").read_text(encoding="utf-8")
    )
    url = capture["source_url"]
    response = json.loads(json.dumps(capture["scrapecreators_response"]))
    response["data"]["xdt_shortcode_media"]["edge_media_to_caption"]["edges"][0]["node"]["text"] = (
        "Butter chicken rice\nIngredients\n1 cup rice\n2 chicken thighs"
    )
    metadata = parse_scrapecreators_reel_response(response, url)
    transcribed = []
    store = FakeStore()

    async def fetch_reel(_url):
        return metadata

    async def transcribe(video_url):
        transcribed.append(video_url)
        return capture["audio"]["transcript"]

    async def replay_audio(*_args, **_kwargs):
        return gemini.AudioRecipeEvidence.model_validate(audio_fixture["response"])

    def no_gemini(*_args, **_kwargs):
        raise AssertionError("Gemini must not be called")

    monkeypatch.setattr(production.scraper, "fetch_reel", fetch_reel)
    monkeypatch.setattr(production, "is_safe_public_destination", lambda _url: _safe())
    monkeypatch.setattr(sources, "is_safe_public_destination", lambda _url: _safe())
    monkeypatch.setattr(production, "TranscriptStore", lambda: store)
    monkeypatch.setattr(transcription, "transcribe_video", transcribe)
    monkeypatch.setattr(gemini, "extract_audio_recipe_evidence", replay_audio)
    monkeypatch.setattr(gemini, "_build_client", no_gemini)

    first, *_ = await production.acquire_and_extract_url(url, gemini.UsageTracker())
    second, *_ = await production.acquire_and_extract_url(url, gemini.UsageTracker())

    assert len(transcribed) == 1
    assert first.outcome == second.outcome == "complete"
    assert first.recipe == second.recipe
    assert [item.event for item in first.trace] == [item.event for item in second.trace]
