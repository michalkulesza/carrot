"""Production acquisition and dependency assembly for extraction v2."""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from contextlib import contextmanager
from urllib.parse import urljoin, urlsplit
from urllib.parse import urlunsplit

import httpx
from bs4 import BeautifulSoup

from api.services.safe_http import safe_async_client
from api.config import settings
from api.models import ImportMetadata
from api.services import gemini
from api.services.extraction_v2.adapters import GeminiAudioEvidenceExtractor
from api.services.extraction_v2.challenge import looks_like_bot_challenge
from api.services.extraction_v2.contracts import (
    Capture, Comment, ExtractedRecipe, ExtractionOutcome, FailureReason, FailedOutcome,
    ExtractionStage, HtmlPayload, ImageTextPayload, SocialPayload, TextPayload, TraceEvent,
)
from api.services.extraction_v2.extractor import RecipeEvidenceExtractor
from api.services.extraction_v2.gemini_selection import (
    GeminiTextSelectionProvider, HybridTextExtractor,
)
from api.services.extraction_v2.language import LinguaLanguageDetector
from api.services.extraction_v2.orchestrator import (
    NATIVE_CAPTIONS_SOURCE, ExtractionDependencies, ExtractionOrchestrator,
)
from api.services.extraction_v2.sources import (
    BROWSER_HEADERS, GeminiTranscriptionProvider, HttpLinkedPageProvider, PlatformTranscriptionProvider,
    ScrapeCreatorsTranscriptionProvider, is_safe_public_destination,
)
from api.services.monitoring import log_fetch_attempt, report_residential_failure
from api.services.scraper import ReelMetadata, scraper
from api.services.transcript_cache import CachedTranscriptionProvider, TranscriptStore
from api.services.video_identity import VideoIdentity, canonicalize_youtube_url, response_video_identity
from api.services.video_titles import caption_title_override
from api.services.html_renderer import RendererFailure, render_url

log = logging.getLogger(__name__)


class SourceBlocked(Exception):
    """The site served an anti-bot challenge instead of the document."""


class EgressUnavailable(Exception):
    """The residential egress could not be reached at all."""


ExtractingCallback = Callable[[], Awaitable[None]]

_MAX_HTML_BYTES = 2 * 1024 * 1024
_MAX_REDIRECTS = 5
_CHALLENGE_STATUSES = (202, 403, 429, 503)
_SOCIAL_SUFFIXES = ("instagram.com", "tiktok.com", "youtube.com", "youtu.be")
# Must stay in sync with UNSUPPORTED_HOST_SUFFIXES in packages/shared/src/utils/importSource.ts
# and apps/mobile/targets/share/UnsupportedHosts.swift. music.youtube.com is still blocked.
_UNSUPPORTED_SOCIAL_SUFFIXES = (
    "facebook.com", "fb.watch", "music.youtube.com", "pinterest.com",
    "x.com", "twitter.com", "snapchat.com",
)


def _host_matches(host: str, suffixes: tuple[str, ...]) -> bool:
    return any(host == suffix or host.endswith(f".{suffix}") for suffix in suffixes)


def is_html_source(url: str) -> bool:
    host = (urlsplit(url).hostname or "").casefold().rstrip(".")
    return not _host_matches(host, _SOCIAL_SUFFIXES + _UNSUPPORTED_SOCIAL_SUFFIXES)


def _safe_source_url(url: str) -> str:
    parsed = urlsplit(url)
    return urlunsplit((parsed.scheme, parsed.hostname or "", "", "", ""))


def create_production_orchestrator(usage: gemini.UsageTracker) -> ExtractionOrchestrator:
    extractor = HybridTextExtractor(
        RecipeEvidenceExtractor(),
        GeminiTextSelectionProvider(usage=usage, timeout_seconds=20),
    )
    return ExtractionOrchestrator(ExtractionDependencies(
        extractor=extractor,
        language_detector=LinguaLanguageDetector(),
        linked_page_provider=HttpLinkedPageProvider(),
        transcription_provider=CachedTranscriptionProvider(
            PlatformTranscriptionProvider(GeminiTranscriptionProvider(), ScrapeCreatorsTranscriptionProvider()),
            TranscriptStore(),
        ),
        audio_evidence_extractor=GeminiAudioEvidenceExtractor(usage=usage),
    ))


async def _fetch_html(url: str, proxy: str | None = None) -> tuple[str, str]:
    current = url
    async with safe_async_client(
        proxy or settings.outbound_proxy_url or None,
        timeout=httpx.Timeout(20, connect=8), follow_redirects=False, headers=BROWSER_HEADERS,
    ) as client:
        for _ in range(_MAX_REDIRECTS + 1):
            if not await is_safe_public_destination(current):
                raise ValueError("URL does not resolve to a public HTTP destination")
            async with client.stream("GET", current) as response:
                if response.is_redirect:
                    location = response.headers.get("location")
                    if not location:
                        raise ValueError("redirect did not provide a destination")
                    current = urljoin(current, location)
                    continue
                content_type = response.headers.get("content-type", "").casefold()
                if not response.is_success:
                    if response.status_code in _CHALLENGE_STATUSES:
                        raise SourceBlocked(f"blocked (HTTP {response.status_code})")
                    response.raise_for_status()
                if content_type and "html" not in content_type:
                    response.raise_for_status()
                    raise ValueError("URL response is not HTML")
                length = response.headers.get("content-length")
                if length and int(length) > _MAX_HTML_BYTES:
                    raise ValueError("HTML response exceeds size limit")
                body = bytearray()
                async for chunk in response.aiter_bytes():
                    body.extend(chunk)
                    if len(body) > _MAX_HTML_BYTES:
                        raise ValueError("HTML response exceeds size limit")
                text = bytes(body).decode(response.encoding or "utf-8", errors="replace")
                if looks_like_bot_challenge(text):
                    raise SourceBlocked(f"bot challenge (HTTP {response.status_code})")
                return text, str(response.url)
    raise ValueError("URL exceeded redirect limit")


_residential_gate = asyncio.Semaphore(2)  # home bandwidth and home IP reputation
_NOT_UNREACHABLE_RENDER_CATEGORIES = {"empty_html", "bot_challenge"}


@contextmanager
def _fetch_attempt(url: str, route: str, step: str, *, fallback: bool):
    """One structured log line and one Sentry log per page-fetch attempt; the body sets `record["outcome"]`."""
    record = {"outcome": "error"}
    started = time.monotonic()
    try:
        yield record
    finally:
        log_fetch_attempt(
            log, host=urlsplit(url).hostname or "", route=route, step=step, outcome=record["outcome"],
            duration_ms=int((time.monotonic() - started) * 1000), fallback=fallback,
        )


def _renderer_outcome(category: str) -> str:
    return "renderer_" + category.removeprefix("renderer_")


def _normal_route() -> str:
    return "warp" if settings.outbound_proxy_url else "direct"


async def _fetch_html_recorded(record: dict, url: str, proxy: str | None = None) -> tuple[str, str]:
    try:
        result = await (_fetch_html(url, proxy=proxy) if proxy else _fetch_html(url))
    except SourceBlocked:
        record["outcome"] = "challenge"
        raise
    except httpx.HTTPStatusError as error:
        record["outcome"] = f"http_{error.response.status_code}"
        raise
    except httpx.TransportError:
        record["outcome"] = "unavailable"
        raise
    record["outcome"] = "ok"
    return result


def _report_unavailable(url: str, step: str, outcome: str, error: str) -> None:
    host = urlsplit(url).hostname or ""
    log.warning("event=residential_unavailable host=%s step=%s error=%s", host, step, error)
    report_residential_failure("unavailable", step=step, outcome=outcome, host=host)


def _render_unreachable(category: str) -> bool:
    return not category.startswith("http_") and category not in _NOT_UNREACHABLE_RENDER_CATEGORIES


async def _acquire_residential(url: str) -> tuple[str, str, str]:
    """Fallback after a bot challenge: residential renderer, then residential raw fetch. Raises SourceBlocked, or EgressUnavailable when the egress was unreachable."""
    last_step, last_record, reported_unavailable = "none", {"outcome": "error"}, False
    async with _residential_gate:
        if settings.residential_renderer_url:
            last_step = "render"
            try:
                with _fetch_attempt(url, "residential", "render", fallback=True) as record:
                    last_record = record
                    try:
                        rendered = await render_url(url, renderer_url=settings.residential_renderer_url)
                    except RendererFailure as error:
                        record["outcome"] = _renderer_outcome(error.category)
                        raise
                    blocked = looks_like_bot_challenge(rendered.html)
                    record["outcome"] = "challenge" if blocked else "ok"
                if not blocked:
                    return rendered.html, rendered.final_url, "residential_rendered"
            except RendererFailure as error:
                if not error.operational:
                    raise
                if _render_unreachable(error.category):
                    _report_unavailable(url, "render", last_record["outcome"], error.category)
                    reported_unavailable = True
        if settings.residential_proxy_url:
            last_step = "raw"
            reported_unavailable = False
            try:
                with _fetch_attempt(url, "residential", "raw", fallback=True) as record:
                    last_record = record
                    html, final_url = await _fetch_html_recorded(record, url, proxy=settings.residential_proxy_url)
                return html, final_url, "residential_raw_fallback"
            except SourceBlocked:
                pass
            except httpx.HTTPStatusError as error:
                if error.response.status_code not in _CHALLENGE_STATUSES:
                    raise
            except httpx.TransportError as error:
                _report_unavailable(url, "raw", last_record["outcome"], type(error).__name__)
                reported_unavailable = True
        if not reported_unavailable:
            report_residential_failure(
                "blocked", step=last_step, outcome=last_record["outcome"], host=urlsplit(url).hostname or "",
            )
        failure = (
            EgressUnavailable("residential egress unreachable") if reported_unavailable
            else SourceBlocked("residential egress blocked")
        )
        failure.residential_step = last_step
        failure.residential_outcome = last_record["outcome"]
        raise failure


def _failure(url: str, reason: FailureReason, stage: ExtractionStage) -> FailedOutcome:
    return FailedOutcome(outcome="failed", source_url=url, evidence=[], trace=[], reason=reason, failed_stage=stage)


def _og_image(html: str, base_url: str) -> str | None:
    tag = BeautifulSoup(html, "html.parser").find("meta", attrs={"property": "og:image"})
    content = str(tag.get("content") or "").strip() if tag else ""
    url = urljoin(base_url, content) if content else None
    return url if url and urlsplit(url).scheme in ("http", "https") else None


async def _cache_native_captions(identity: VideoIdentity, metadata: ReelMetadata) -> None:
    audio_seconds = metadata.duration_ms // 1000 if metadata.duration_ms else None
    try:
        await TranscriptStore().put(
            identity, metadata.transcript, source=NATIVE_CAPTIONS_SOURCE, model=None,
            language=metadata.language, audio_seconds=audio_seconds,
        )
    except Exception:
        log.warning("event=transcript_cache_write_failed", exc_info=True)


def _title_from_linked_page(recipe: ExtractedRecipe) -> bool:
    return bool(recipe.title) and any(
        reference.evidence_id.startswith("linked_page:") for reference in recipe.title_references
    )


def _with_social_title(outcome: ExtractionOutcome, metadata: ReelMetadata, *, is_youtube: bool) -> ExtractionOutcome:
    if isinstance(outcome, FailedOutcome):
        return outcome

    if not is_youtube and _title_from_linked_page(outcome.recipe):
        return outcome

    title = metadata.title if is_youtube else caption_title_override(outcome.recipe.title, metadata.description)
    if title is None:
        return outcome

    recipe = outcome.recipe.model_copy(update={"title": title, "title_references": []})
    return outcome.model_copy(update={"recipe": recipe})


async def acquire_and_extract_url(
    url: str, usage: gemini.UsageTracker, *, on_extracting: ExtractingCallback | None = None,
) -> tuple[ExtractionOutcome, ImportMetadata, dict]:
    if not await is_safe_public_destination(url):
        return _failure(url, FailureReason.INVALID_INPUT, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
    host = (urlsplit(url).hostname or "").casefold().rstrip(".")
    if _host_matches(host, _SOCIAL_SUFFIXES):
        is_youtube = _host_matches(host, ("youtube.com", "youtu.be"))
        if is_youtube:
            canonical_youtube_url = canonicalize_youtube_url(url)
            if canonical_youtube_url is None:
                return _failure(url, FailureReason.UNSUPPORTED_SOURCE, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
            url = canonical_youtube_url
        try:
            metadata = await scraper.fetch_reel(url)
        except Exception:
            return _failure(url, FailureReason.SOURCE_FETCH_FAILED, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
        safe_video = metadata.video_url if metadata.video_url and await is_safe_public_destination(metadata.video_url) else None
        comments = [Comment.model_validate(comment) for comment in metadata.comments[:100]]
        capture_errors = []
        if not metadata.description.strip():
            capture_errors.append("caption_unavailable")
        if safe_video is None and not is_youtube:
            capture_errors.append("media_url_unavailable")
        identity = response_video_identity(url, metadata.raw_response)
        audio_identity = {"platform": identity.platform, "video_id": identity.video_id} if identity else None
        if identity and metadata.transcript:
            await _cache_native_captions(identity, metadata)
        audio_status = "transcript_provider" if is_youtube else "available" if safe_video else "unavailable"
        envelope = SocialPayload(
            schema_version=1, kind="social", source_url=metadata.canonical_url,
            capture=Capture(status="partial" if capture_errors else "complete", errors=capture_errors),
            scrapecreators_response=metadata.raw_response, comments=comments,
            audio={
                "video_url": safe_video, "identity": audio_identity, "duration_ms": metadata.duration_ms,
                "transcript": metadata.transcript,
                "transcript_source": NATIVE_CAPTIONS_SOURCE if metadata.transcript else None,
                "speech_detected": metadata.speech_detected,
                "status": audio_status,
            },
        ).model_dump(mode="json")
        if on_extracting is not None:
            await on_extracting()
        outcome = await create_production_orchestrator(usage).extract(envelope)
        outcome = _with_social_title(outcome, metadata, is_youtube=is_youtube)
        source_capture = {
            "schema_version": 1, "kind": "social", "raw_response": metadata.raw_response,
            "capture": envelope["capture"],
        }
        return outcome, ImportMetadata(
            source_url=metadata.canonical_url, thumbnail_url=metadata.thumbnail_url,
            creator_handle=metadata.creator_handle,
        ), source_capture
    if _host_matches(host, _UNSUPPORTED_SOCIAL_SUFFIXES):
        return _failure(url, FailureReason.UNSUPPORTED_SOURCE, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
    render_status = "rendered"
    renderer_failure = None
    try:
        try:
            with _fetch_attempt(url, _normal_route(), "render", fallback=False) as record:
                try:
                    rendered = await render_url(url)
                except RendererFailure as error:
                    record["outcome"] = _renderer_outcome(error.category)
                    raise
                html, final_url = rendered.html, rendered.final_url
                if looks_like_bot_challenge(html):
                    record["outcome"] = "challenge"
                    raise RendererFailure("bot_challenge", operational=True)
                record["outcome"] = "ok"
        except RendererFailure as error:
            if not error.operational:
                raise
            renderer_failure = error.category
            render_status = "raw_fallback"
            with _fetch_attempt(url, _normal_route(), "raw", fallback=True) as record:
                html, final_url = await _fetch_html_recorded(record, url)
    except SourceBlocked:
        log.warning("source blocked by bot challenge (renderer_failure=%s)", renderer_failure)
        if not (settings.residential_proxy_url or settings.residential_renderer_url):
            return _failure(url, FailureReason.SOURCE_BLOCKED, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
        try:
            html, final_url, render_status = await _acquire_residential(url)
        except (SourceBlocked, EgressUnavailable) as residential_failure:
            unavailable = isinstance(residential_failure, EgressUnavailable)
            reason = FailureReason.EGRESS_UNAVAILABLE if unavailable else FailureReason.SOURCE_BLOCKED
            failure = _failure(url, reason, ExtractionStage.INPUT)
            failure.trace.append(TraceEvent(
                stage=ExtractionStage.INPUT,
                event="residential_unavailable" if unavailable else "residential_blocked",
                detail=f"{getattr(residential_failure, 'residential_step', '')}:{getattr(residential_failure, 'residential_outcome', '')}",
            ))
            return failure, ImportMetadata(source_url=url), {}
        except Exception:
            return _failure(url, FailureReason.SOURCE_FETCH_FAILED, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
    except Exception:
        return _failure(url, FailureReason.SOURCE_FETCH_FAILED, ExtractionStage.INPUT), ImportMetadata(source_url=url), {}
    return await _extract_html(
        url, final_url, html, usage, render_status=render_status, renderer_failure=renderer_failure,
        on_extracting=on_extracting,
    )


async def extract_captured_html(
    url: str, final_url: str, html: str, usage: gemini.UsageTracker,
    *, on_extracting: ExtractingCallback | None = None,
) -> tuple[ExtractionOutcome, ImportMetadata, dict]:
    return await _extract_html(url, final_url, html, usage, render_status="device_capture", on_extracting=on_extracting)


async def _extract_html(
    url: str, final_url: str, html: str, usage: gemini.UsageTracker,
    *, render_status: str, renderer_failure: str | None = None, on_extracting: ExtractingCallback | None = None,
) -> tuple[ExtractionOutcome, ImportMetadata, dict]:
    payload = HtmlPayload(
        schema_version=1, kind="html", source_url=final_url,
        capture=Capture(status="complete"), html=html,
    )
    if on_extracting is not None:
        await on_extracting()
    outcome = await create_production_orchestrator(usage).extract(payload.model_dump(mode="json"))
    outcome.trace.append(TraceEvent(
        stage=ExtractionStage.INPUT, event=f"html_{render_status}", detail=renderer_failure,
    ))
    source_capture = {"schema_version": 1, "kind": "html", "requested_url": _safe_source_url(url), "final_url": _safe_source_url(final_url),
                      "render_status": render_status, "renderer_failure": renderer_failure, "html": html}
    return outcome, ImportMetadata(source_url=final_url, thumbnail_url=_og_image(html, final_url)), source_capture


async def extract_pasted_text(text: str, usage: gemini.UsageTracker) -> ExtractionOutcome:
    payload = TextPayload(schema_version=1, kind="text", text=text[:20000])
    return await create_production_orchestrator(usage).extract(payload.model_dump(mode="json"))


async def extract_image_transcript(text: str, usage: gemini.UsageTracker) -> ExtractionOutcome:
    payload = ImageTextPayload(schema_version=1, kind="image_text", text=text)
    return await create_production_orchestrator(usage).extract(payload.model_dump(mode="json"))
