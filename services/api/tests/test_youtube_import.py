from __future__ import annotations

import copy
import json
from dataclasses import dataclass, field
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest

from api.services import gemini
from api.services.extraction_v2 import production, sources
from api.services.extraction_v2.contracts import (
    ExtractedRecipe, FailureReason, IngredientEvidence, RecipeComponentEvidence, StepEvidence,
)
from api.services.extraction_v2.orchestrator import ExtractionDependencies, ExtractionOrchestrator
from api.services.extraction_v2.sources import (
    GeminiTranscriptionProvider, LinkedPage, PlatformTranscriptionProvider, ScrapeCreatorsTranscriptionProvider,
    TranscriptionRequest,
)
from api.services.scraper import (
    ScrapeCreatorsClient, ScrapeCreatorsHttpError, YoutubeTranscript, parse_scrapecreators_reel_response,
)
from api.services.transcript_cache import CachedTranscriptionProvider
from api.services.video_titles import clean_youtube_title
from api.services.video_identity import VideoIdentity, canonicalize_youtube_url, video_identity, youtube_video_id
from test_extraction_orchestrator import FakeAudioExtractor, FakeExtractor, FakeLanguageDetector, FakePages

FIXTURES = Path(__file__).parent / "fixtures"
VIDEO = json.loads((FIXTURES / "youtube-video-doc-example.json").read_text(encoding="utf-8"))
TRANSCRIPT = json.loads((FIXTURES / "youtube-transcript-doc-example.json").read_text(encoding="utf-8"))
VIDEO_ID = "Y2Ah_DFr8cw"
WATCH_URL = f"https://www.youtube.com/watch?v={VIDEO_ID}"
SHORT_URL = f"https://www.youtube.com/shorts/{VIDEO_ID}"
LINK = "https://example.com/full"


def _video(**overrides) -> dict:
    data = copy.deepcopy(VIDEO)
    data.update(overrides)
    return data


@pytest.mark.parametrize("url", [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&index=2&t=30s&feature=share",
    "https://youtube.com/watch?v=dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube.com/live/dQw4w9WgXcQ?feature=share",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
])
def test_video_urls_canonicalize_to_watch(url) -> None:
    assert youtube_video_id(url) == "dQw4w9WgXcQ"
    assert canonicalize_youtube_url(url) == "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    assert video_identity(url) == VideoIdentity("youtube", "dQw4w9WgXcQ")


def test_shorts_url_keeps_shorts_form() -> None:
    url = "https://m.youtube.com/shorts/dQw4w9WgXcQ?si=abc"

    assert canonicalize_youtube_url(url) == "https://www.youtube.com/shorts/dQw4w9WgXcQ"
    assert youtube_video_id(url) == "dQw4w9WgXcQ"


@pytest.mark.parametrize("url", [
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/@somechannel",
    "https://www.youtube.com/channel/UCWH3hing1Qb4LnkRfQdxsxQ",
    "https://www.youtube.com/playlist?list=PL1234567890A",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/watch?list=PL1234567890A",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/watch?v=waytoolongvideoid",
    "https://youtu.be/",
    "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    "ftp://youtu.be/dQw4w9WgXcQ",
])
def test_unsupported_youtube_urls_are_rejected(url) -> None:
    assert youtube_video_id(url) is None
    assert canonicalize_youtube_url(url) is None


def test_full_fixture_parses() -> None:
    metadata = parse_scrapecreators_reel_response(VIDEO, "https://youtu.be/Y2Ah_DFr8cw?si=x")

    assert metadata.description == VIDEO["title"]
    assert metadata.thumbnail_url == VIDEO["thumbnail"]
    assert metadata.creator_handle == "afroballer8906"
    assert metadata.creator_id == "UCWH3hing1Qb4LnkRfQdxsxQ"
    assert metadata.video_url is None
    assert metadata.canonical_url == WATCH_URL
    assert metadata.video_id == VIDEO_ID
    assert metadata.duration_ms == 348000
    assert metadata.comments == []
    assert metadata.linked_urls == []


def test_title_and_description_are_joined_and_links_deduplicated() -> None:
    data = _video(
        description=f"Ingredients: 1 egg\nFull recipe {LINK} and {LINK}",
        descriptionLinks=[{"url": LINK, "text": "recipe"}, "https://example.com/other", {"text": "no url"}, 5],
    )

    metadata = parse_scrapecreators_reel_response(data, WATCH_URL)

    assert metadata.description == f"{VIDEO['title']}\n\nIngredients: 1 egg\nFull recipe {LINK} and {LINK}"
    assert metadata.linked_urls == [LINK, "https://example.com/other"]


@pytest.mark.parametrize("links", [None, [], ["https://example.com/a"], [{"url": "https://example.com/a"}]])
def test_description_links_shapes(links) -> None:
    data = _video(description="Plain text")
    data.pop("descriptionLinks")
    if links is not None:
        data["descriptionLinks"] = links

    metadata = parse_scrapecreators_reel_response(data, WATCH_URL)

    assert metadata.linked_urls == (["https://example.com/a"] if links and links != [] else [])


def test_null_description_falls_back_to_title() -> None:
    metadata = parse_scrapecreators_reel_response(_video(description=None, title="Easy carbonara"), WATCH_URL)

    assert metadata.description == "Easy carbonara"


def test_uploader_is_used_when_channel_is_missing() -> None:
    data = _video()
    data.pop("channel")

    metadata = parse_scrapecreators_reel_response(data, WATCH_URL)

    assert metadata.creator_handle == "Afroballer"
    assert metadata.creator_id == "UCWH3hing1Qb4LnkRfQdxsxQ"


def test_channel_handle_at_sign_is_stripped() -> None:
    data = _video(channel={"id": "UC1", "handle": "@chef"})

    assert parse_scrapecreators_reel_response(data, WATCH_URL).creator_handle == "chef"


def test_short_type_gives_shorts_canonical_url() -> None:
    metadata = parse_scrapecreators_reel_response(_video(type="short"), "https://youtu.be/Y2Ah_DFr8cw")

    assert metadata.canonical_url == SHORT_URL


@pytest.mark.parametrize("thumbnail", [{"url": "https://i.ytimg.com/a.jpg"}, [{"url": "https://i.ytimg.com/a.jpg"}], "https://i.ytimg.com/a.jpg"])
def test_thumbnail_shapes(thumbnail) -> None:
    assert parse_scrapecreators_reel_response(_video(thumbnail=thumbnail), WATCH_URL).thumbnail_url == "https://i.ytimg.com/a.jpg"


def _patch_client(monkeypatch, respond) -> list[dict]:
    seen: list[dict] = []
    real_client = httpx.AsyncClient

    def factory(**kwargs):
        seen.append(kwargs)
        return real_client(transport=httpx.MockTransport(respond), **kwargs)

    monkeypatch.setattr("api.services.scraper.httpx.AsyncClient", factory)
    return seen


@pytest.mark.asyncio
async def test_fetch_reel_routes_youtube_with_cache_param(monkeypatch) -> None:
    requests = []

    def respond(request):
        requests.append(request)
        return httpx.Response(200, json=VIDEO)

    seen = _patch_client(monkeypatch, respond)

    metadata = await ScrapeCreatorsClient().fetch_reel(WATCH_URL)

    request, = requests
    assert request.url.path == "/v1/youtube/video"
    assert dict(request.url.params) == {"url": WATCH_URL, "cache_max_age": "30d"}
    assert seen[0]["timeout"] == httpx.Timeout(20, connect=8)
    assert metadata.canonical_url == WATCH_URL


@pytest.mark.asyncio
async def test_fetch_transcript_success_uses_long_timeout(monkeypatch) -> None:
    requests = []

    def respond(request):
        requests.append(request)
        return httpx.Response(200, json=TRANSCRIPT)

    seen = _patch_client(monkeypatch, respond)

    result = await ScrapeCreatorsClient().fetch_youtube_transcript(WATCH_URL)

    request, = requests
    assert request.url.path == "/v1/youtube/video/transcript"
    assert dict(request.url.params) == {"url": WATCH_URL, "cache_max_age": "30d"}
    assert seen[0]["timeout"] == httpx.Timeout(60, connect=8)
    assert result == YoutubeTranscript(text=TRANSCRIPT["transcript_only_text"], language="English")


@pytest.mark.asyncio
@pytest.mark.parametrize("body", [
    {"transcript": None, "transcript_only_text": None, "language": None},
    {"transcript_only_text": "   "},
    {},
])
async def test_fetch_transcript_null_is_none(monkeypatch, body) -> None:
    _patch_client(monkeypatch, lambda _request: httpx.Response(200, json=body))

    assert await ScrapeCreatorsClient().fetch_youtube_transcript(WATCH_URL) is None


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [402, 403, 404, 500])
async def test_fetch_transcript_http_errors_raise(monkeypatch, status) -> None:
    _patch_client(monkeypatch, lambda _request: httpx.Response(status, json={"message": "no"}))

    with pytest.raises(ScrapeCreatorsHttpError) as raised:
        await ScrapeCreatorsClient().fetch_youtube_transcript(WATCH_URL)

    assert raised.value.response.status_code == status


@pytest.mark.asyncio
async def test_provider_truncates_without_splitting_words() -> None:
    text = "word " * (sources._MAX_YOUTUBE_TRANSCRIPT_CHARS // 5 + 1000)
    client = SimpleNamespace(fetch_youtube_transcript=_returning(YoutubeTranscript(text, "English")))

    result, provenance = await ScrapeCreatorsTranscriptionProvider(client).transcribe_with_provenance(_request())

    assert len(result) <= sources._MAX_YOUTUBE_TRANSCRIPT_CHARS
    assert result.endswith("word") and result.split() == ["word"] * len(result.split())
    assert provenance == sources.TranscriptProvenance("scrapecreators_youtube", None, "English")


@pytest.mark.asyncio
async def test_provider_long_video_raises_before_http() -> None:
    client = SimpleNamespace(fetch_youtube_transcript=_returning(pytest.fail))

    with pytest.raises(sources.VideoTooLong) as raised:
        await ScrapeCreatorsTranscriptionProvider(client).transcribe(_request(duration_ms=sources._MAX_YOUTUBE_DURATION_MS + 1))

    assert raised.value.trace_detail == "video_too_long"


@pytest.mark.asyncio
async def test_provider_reports_402_to_monitoring(monkeypatch) -> None:
    reports = []
    monkeypatch.setattr(sources, "report_service_failure", lambda *args, **kwargs: reports.append((args, kwargs)))

    async def fail(_url):
        raise ScrapeCreatorsHttpError(httpx.Response(402, request=httpx.Request("GET", "https://x")), "/transcript")

    client = SimpleNamespace(fetch_youtube_transcript=fail)

    with pytest.raises(ScrapeCreatorsHttpError):
        await ScrapeCreatorsTranscriptionProvider(client).transcribe(_request())

    (args, kwargs), = reports
    assert args == ("scrapecreators_out_of_credits",) and kwargs["status_code"] == 402


@pytest.mark.asyncio
async def test_platform_provider_routes_by_identity() -> None:
    gemini_calls, youtube_calls = [], []

    class Fake:
        def __init__(self, calls, name):
            self.calls, self.name = calls, name

        async def transcribe(self, request):
            self.calls.append(request)
            return self.name

    provider = PlatformTranscriptionProvider(Fake(gemini_calls, "gemini"), Fake(youtube_calls, "youtube"))

    assert await provider.transcribe(_request()) == "youtube"
    assert await provider.transcribe(_request(identity=VideoIdentity("tiktok", "1"))) == "gemini"
    assert await provider.transcribe(_request(identity=None)) == "gemini"
    assert (len(youtube_calls), len(gemini_calls)) == (1, 2)


def _returning(value):
    async def call(_url):
        if callable(value):
            return value()
        return value

    return call


def _request(*, identity=VideoIdentity("youtube", VIDEO_ID), duration_ms=None) -> TranscriptionRequest:
    return TranscriptionRequest(video_url=None, identity=identity, duration_ms=duration_ms, source_url=WATCH_URL)


@dataclass
class MemoryStore:
    rows: dict = field(default_factory=dict)

    async def get(self, identity):
        return self.rows.get(identity)

    async def put(self, identity, transcript, *, source, model, language, audio_seconds) -> None:
        self.rows[identity] = SimpleNamespace(
            transcript=transcript, source=source, model=model, language=language, audio_seconds=audio_seconds,
        )


def _recipe(*, ingredients=(), steps=()) -> ExtractedRecipe:
    return ExtractedRecipe(components=[RecipeComponentEvidence(
        ingredients=[IngredientEvidence(text=text, evidence_ids=[source]) for text, source in ingredients],
        steps=[StepEvidence(text=text, evidence_ids=[source]) for text, source in steps],
    )])


class Harness:
    def __init__(self, monkeypatch, *, description, text_recipe, html_recipe=None, pages=None, duration_ms=348000, transcript_result="Toast the bread.", title=None):
        self.transcript_calls: list[str] = []
        self.store = MemoryStore()
        self.pages = FakePages(pages or {})
        self.audio = FakeAudioExtractor(_recipe(steps=[("Toast the bread in the oven.", "transcript:0")]))
        title_override = {} if title is None else {"title": title}
        self.metadata = parse_scrapecreators_reel_response(
            _video(description=description, durationMs=duration_ms, **title_override), WATCH_URL,
        )
        self.fetched: list[str] = []
        harness = self

        async def fetch_reel(url):
            harness.fetched.append(url)
            return harness.metadata

        async def fetch_transcript(url, *, language=None):
            harness.transcript_calls.append(url)
            if isinstance(transcript_result, Exception):
                raise transcript_result
            return None if transcript_result is None else YoutubeTranscript(transcript_result, "English")

        async def safe(_url):
            return True

        def orchestrator(_usage):
            provider = CachedTranscriptionProvider(
                PlatformTranscriptionProvider(GeminiTranscriptionProvider(), ScrapeCreatorsTranscriptionProvider(production.scraper)),
                harness.store,
            )
            return ExtractionOrchestrator(ExtractionDependencies(
                FakeExtractor(text_result=text_recipe, html_result=html_recipe or _recipe()), FakeLanguageDetector(), self.pages,
                transcription_provider=provider, audio_evidence_extractor=self.audio,
            ))

        monkeypatch.setattr(production.scraper, "fetch_reel", fetch_reel)
        monkeypatch.setattr(production.scraper, "fetch_youtube_transcript", fetch_transcript)
        monkeypatch.setattr(production, "is_safe_public_destination", safe)
        monkeypatch.setattr(sources, "is_safe_public_destination", safe)
        monkeypatch.setattr(production, "create_production_orchestrator", orchestrator)
        monkeypatch.setattr(production, "TranscriptStore", lambda: harness.store)
        monkeypatch.setattr(gemini, "_build_client", lambda *_a, **_k: pytest.fail("Gemini must not be used"))

    async def run(self, url="https://youtu.be/Y2Ah_DFr8cw?si=tracking"):
        return await production.acquire_and_extract_url(url, gemini.UsageTracker())


@pytest.mark.parametrize(("raw", "cleaned"), [
    ("Easy Carbonara #shorts", "Easy Carbonara"),
    ("#pasta Creamy   tomato pasta 🍝 #dinner#quick", "Creamy tomato pasta 🍝"),
    ("Mum's Sunday roast", "Mum's Sunday roast"),
    ("#shorts #food", None),
    ("", None),
    (None, None),
])
def test_clean_youtube_title(raw, cleaned) -> None:
    assert clean_youtube_title(raw) == cleaned


def test_youtube_caption_keeps_raw_title() -> None:
    metadata = parse_scrapecreators_reel_response(_video(title="Easy Carbonara #shorts", description="Body"), WATCH_URL)

    assert metadata.title == "Easy Carbonara"
    assert metadata.description == "Easy Carbonara #shorts\n\nBody"


def _complete_recipe() -> ExtractedRecipe:
    recipe = _recipe(ingredients=[("1 egg", "caption:0")], steps=[("Cook.", "caption:0")])
    return recipe.model_copy(update={"title": "Extractor title"})


@pytest.mark.asyncio
async def test_youtube_title_overrides_extracted_title(monkeypatch) -> None:
    harness = Harness(
        monkeypatch, description="Ingredients: 1 egg. Steps: cook.", text_recipe=_complete_recipe(),
        title="Easy Carbonara #shorts",
    )

    outcome, *_ = await harness.run()

    assert outcome.recipe.title == "Easy Carbonara"
    assert outcome.recipe.title_references == []


@pytest.mark.asyncio
async def test_hashtag_only_youtube_title_keeps_extracted_title(monkeypatch) -> None:
    harness = Harness(
        monkeypatch, description="Ingredients: 1 egg. Steps: cook.", text_recipe=_complete_recipe(),
        title="#shorts #recipe",
    )

    outcome, *_ = await harness.run()

    assert outcome.recipe.title == "Extractor title"


def _events(outcome) -> list[str]:
    return [item.event for item in outcome.trace]


@pytest.mark.asyncio
async def test_complete_description_never_calls_transcript(monkeypatch) -> None:
    harness = Harness(
        monkeypatch, description="Ingredients: 1 egg. Steps: cook.",
        text_recipe=_recipe(ingredients=[("1 egg", "caption:0")], steps=[("Cook.", "caption:0")]),
    )

    outcome, metadata, capture = await harness.run()

    assert outcome.outcome == "complete"
    assert harness.fetched == [WATCH_URL]
    assert harness.transcript_calls == []
    assert metadata.source_url == WATCH_URL
    assert metadata.creator_handle == "afroballer8906"
    assert capture["capture"]["errors"] == []


@pytest.mark.asyncio
async def test_linked_page_completes_recipe_without_transcript(monkeypatch) -> None:
    harness = Harness(
        monkeypatch, description=f"Ingredients: 1 egg. Full recipe {LINK}",
        text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]),
        html_recipe=_recipe(steps=[("Cook.", "linked_page:0")]),
        pages={LINK: LinkedPage(LINK, LINK, "<main>Cook.</main>")},
    )

    outcome, *_ = await harness.run()

    assert outcome.outcome == "complete"
    assert harness.pages.calls == [LINK]
    assert harness.transcript_calls == []


@pytest.mark.asyncio
async def test_labelled_recipe_link_is_fetched_first_and_non_recipe_hosts_are_skipped(monkeypatch) -> None:
    sponsor, recipe_link = "https://sponsor.example.com/deal", "https://example.com/recipe/x"
    description = (
        f"Ingredients: 1 egg.\nSponsored by {sponsor}\nMy pan: https://amzn.to/3abc\n"
        f"Instagram https://www.instagram.com/cook/\nFull recipe: {recipe_link}"
    )
    harness = Harness(
        monkeypatch, description=description,
        text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]),
        html_recipe=_recipe(steps=[("Cook.", "linked_page:0")]),
        pages={link: LinkedPage(link, link, "<main>Cook.</main>") for link in (sponsor, recipe_link)},
    )

    outcome, *_ = await harness.run()

    skipped = [item.detail for item in outcome.trace if item.event == "link_skipped"]
    assert outcome.outcome == "complete"
    assert harness.pages.calls == [recipe_link]
    assert "link:https://amzn.to/3abc:non_recipe_host" in skipped
    assert "link:https://www.instagram.com/cook/:non_recipe_host" in skipped
    assert harness.transcript_calls == []


@pytest.mark.asyncio
async def test_sparse_description_transcribes_once_then_hits_cache(monkeypatch) -> None:
    harness = Harness(monkeypatch, description="Ingredients: 1 egg", text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]))

    first, *_ = await harness.run()
    second, *_ = await harness.run("https://www.youtube.com/watch?v=Y2Ah_DFr8cw")

    assert first.outcome == second.outcome == "complete"
    assert harness.transcript_calls == [WATCH_URL]
    row = harness.store.rows[VideoIdentity("youtube", VIDEO_ID)]
    assert (row.source, row.model, row.language) == ("scrapecreators_youtube", None, "English")
    assert "transcribed" in _events(first) and "transcribed" in _events(second)


@pytest.mark.asyncio
@pytest.mark.parametrize("transcript_result", [None, RuntimeError("boom")])
async def test_transcript_failure_keeps_partial_recipe(monkeypatch, transcript_result) -> None:
    harness = Harness(
        monkeypatch, description="Ingredients: 1 egg", text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]),
        transcript_result=transcript_result,
    )

    outcome, *_ = await harness.run()

    assert outcome.outcome == "incomplete"
    failed = next(item for item in outcome.trace if item.event == "transcription_failed")
    assert failed.detail == ("TranscriptUnavailable" if transcript_result is None else "RuntimeError")
    assert harness.store.rows == {}


@pytest.mark.asyncio
async def test_long_video_skips_transcript_with_trace_detail(monkeypatch) -> None:
    harness = Harness(
        monkeypatch, description="Ingredients: 1 egg", text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]),
        duration_ms=sources._MAX_YOUTUBE_DURATION_MS + 60 * 1000,
    )

    outcome, *_ = await harness.run()

    assert harness.transcript_calls == []
    failed = next(item for item in outcome.trace if item.event == "transcription_failed")
    assert failed.detail == "video_too_long"


@pytest.mark.asyncio
async def test_youtube_capture_errors_exclude_media_url_unavailable(monkeypatch) -> None:
    harness = Harness(monkeypatch, description="Ingredients: 1 egg", text_recipe=_recipe(ingredients=[("1 egg", "caption:0")]))

    _outcome, _metadata, capture = await harness.run()

    assert "media_url_unavailable" not in capture["capture"]["errors"]


@pytest.mark.asyncio
@pytest.mark.parametrize("url", [
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/@somechannel",
    "https://www.youtube.com/playlist?list=PL1234567890A",
])
async def test_unsupported_youtube_urls_fail_before_fetching(monkeypatch, url) -> None:
    harness = Harness(monkeypatch, description="x", text_recipe=_recipe())

    outcome, *_ = await harness.run(url)

    assert outcome.outcome == "failed" and outcome.reason == FailureReason.UNSUPPORTED_SOURCE
    assert harness.fetched == []


def test_analytics_classifies_youtube() -> None:
    from api.services.analytics import classify_source_type

    assert classify_source_type("https://youtu.be/dQw4w9WgXcQ") == "youtube"
    assert classify_source_type("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "youtube"
