"""Source adaptation, creator verification, normalization, and URL policy."""

from __future__ import annotations

import asyncio
import ipaddress
import socket
import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Protocol
from urllib.parse import urljoin, urlsplit

import httpx

from api.config import settings
from api.services.extraction_v2.contracts import Comment, EvidenceKind
from api.services.monitoring import report_service_failure
from api.services.scraper import ReelMetadata, ScrapeCreatorsHttpError, parse_scrapecreators_reel_response, scraper
from api.services.html_renderer import RendererFailure, render_url
from api.services.video_identity import VideoIdentity


@dataclass(frozen=True)
class TextSegment:
    id: str
    kind: EvidenceKind
    text: str
    source_url: str
    author_verified: bool | None = None


@dataclass(frozen=True)
class NormalizedText:
    content: str
    evidence_ids: list[str]
    spans: dict[str, tuple[int, int]]


@dataclass(frozen=True)
class LinkedPage:
    requested_url: str
    final_url: str
    html: str
    render_status: str = "raw_fallback"
    renderer_failure: str | None = None


# Must be bumped periodically (stale Chrome majors get blocklisted) and stay in step with the
# renderer's fallback major in services/renderer/server.mjs.
CHROME_MAJOR = 141

BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
        f"(KHTML, like Gecko) Chrome/{CHROME_MAJOR}.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-CH-UA": (
        f'"Chromium";v="{CHROME_MAJOR}", "Google Chrome";v="{CHROME_MAJOR}", "Not.A/Brand";v="99"'
    ),
    "Sec-CH-UA-Mobile": "?0",
    "Sec-CH-UA-Platform": '"macOS"',
    "Upgrade-Insecure-Requests": "1",
    "Sec-Fetch-Dest": "document",
    "Sec-Fetch-Mode": "navigate",
    "Sec-Fetch-Site": "none",
    "Sec-Fetch-User": "?1",
}


class LinkedPageProvider(Protocol):
    async def fetch(self, url: str) -> LinkedPage: ...


@dataclass(frozen=True)
class TranscriptionRequest:
    video_url: str | None
    identity: VideoIdentity | None
    duration_ms: int | None
    source_url: str | None = None


@dataclass(frozen=True)
class TranscriptProvenance:
    source: str
    model: str | None
    language: str | None


GEMINI_PROVENANCE = TranscriptProvenance("gemini", "gemini-3.1-flash-lite", None)
_YOUTUBE_SOURCE = "scrapecreators_youtube"
_MAX_YOUTUBE_TRANSCRIPT_CHARS = 45_000
_MAX_YOUTUBE_DURATION_MS = 30 * 60 * 1000


class TranscriptUnavailable(Exception):
    pass


class VideoTooLong(Exception):
    trace_detail = "video_too_long"


class TranscriptionProvider(Protocol):
    async def transcribe(self, request: TranscriptionRequest) -> str: ...


class HttpLinkedPageProvider:
    """Bounded linked-page fetcher that validates every redirect destination."""

    _MAX_REDIRECTS = 5
    _MAX_RESPONSE_BYTES = 2 * 1024 * 1024

    async def fetch(self, url: str) -> LinkedPage:
        try:
            page = await render_url(url)
            return LinkedPage(url, page.final_url, page.html, "rendered")
        except RendererFailure as error:
            if not error.operational:
                raise
            renderer_failure = error.category
        current_url = url
        timeout = httpx.Timeout(connect=10, read=20, write=10, pool=10)
        async with httpx.AsyncClient(
            timeout=timeout, follow_redirects=False, headers=BROWSER_HEADERS,
            proxy=settings.outbound_proxy_url or None,
        ) as client:
            for _ in range(self._MAX_REDIRECTS + 1):
                if not await is_safe_public_destination(current_url):
                    raise ValueError("linked page URL is not a safe HTTP(S) destination")
                async with client.stream("GET", current_url) as response:
                    if response.is_redirect:
                        location = response.headers.get("location")
                        if not location:
                            raise ValueError("linked page redirect has no location")
                        current_url = urljoin(current_url, location)
                        continue
                    response.raise_for_status()
                    if "html" not in response.headers.get("content-type", "").casefold():
                        raise ValueError("linked page is not HTML")
                    chunks: list[bytes] = []
                    downloaded = 0
                    async for chunk in response.aiter_bytes():
                        downloaded += len(chunk)
                        if downloaded > self._MAX_RESPONSE_BYTES:
                            raise ValueError("linked page exceeds response size limit")
                        chunks.append(chunk)
                    return LinkedPage(url, str(response.url), b"".join(chunks).decode(response.encoding or "utf-8", errors="replace"), "raw_fallback", renderer_failure)
        raise ValueError("linked page exceeded redirect limit")


class GeminiTranscriptionProvider:
    async def transcribe(self, request: TranscriptionRequest) -> str:
        from api.services.transcription import transcribe_video

        if request.video_url is None:
            raise ValueError("video URL is required for transcription")
        return await transcribe_video(request.video_url)

    async def transcribe_with_provenance(self, request: TranscriptionRequest) -> tuple[str, TranscriptProvenance]:
        return await self.transcribe(request), GEMINI_PROVENANCE


def _truncate_at_word(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit]
    if not text[limit].isspace():
        cut = cut.rsplit(None, 1)[0] if len(cut.split()) > 1 else cut
    return cut.rstrip()


class ScrapeCreatorsTranscriptionProvider:
    def __init__(self, client=scraper) -> None:
        self._client = client

    async def transcribe(self, request: TranscriptionRequest) -> str:
        return (await self.transcribe_with_provenance(request))[0]

    async def transcribe_with_provenance(self, request: TranscriptionRequest) -> tuple[str, TranscriptProvenance]:
        if request.duration_ms is not None and request.duration_ms > _MAX_YOUTUBE_DURATION_MS:
            raise VideoTooLong()
        if not request.source_url:
            raise TranscriptUnavailable("source URL is required for transcript lookup")

        try:
            transcript = await self._client.fetch_youtube_transcript(request.source_url)
        except ScrapeCreatorsHttpError as error:
            if error.response.status_code == 402:
                report_service_failure("scrapecreators_out_of_credits", status_code=402, error=error)
            raise
        if transcript is None:
            raise TranscriptUnavailable("no transcript available")

        text = _truncate_at_word(transcript.text, _MAX_YOUTUBE_TRANSCRIPT_CHARS)
        return text, TranscriptProvenance(_YOUTUBE_SOURCE, None, transcript.language)


class PlatformTranscriptionProvider:
    def __init__(self, gemini: GeminiTranscriptionProvider, youtube: ScrapeCreatorsTranscriptionProvider) -> None:
        self._gemini = gemini
        self._youtube = youtube

    def _select(self, request: TranscriptionRequest) -> GeminiTranscriptionProvider | ScrapeCreatorsTranscriptionProvider:
        return self._youtube if request.identity and request.identity.platform == "youtube" else self._gemini

    async def transcribe(self, request: TranscriptionRequest) -> str:
        return await self._select(request).transcribe(request)

    async def transcribe_with_provenance(self, request: TranscriptionRequest) -> tuple[str, TranscriptProvenance]:
        return await self._select(request).transcribe_with_provenance(request)


def parse_social_metadata(payload: dict, source_url: str) -> ReelMetadata:
    return parse_scrapecreators_reel_response(payload, source_url)


def normalize_handle(handle: str | None) -> str | None:
    if not handle:
        return None

    normalized = handle.strip().removeprefix("@").casefold()
    return normalized or None


def verified_creator_comments(
    comments: Iterable[Comment],
    creator_handle: str | None,
    creator_id: str | None = None,
) -> tuple[list[Comment], list[str]]:
    """Accept only a stable ID match or an exact normalized handle match."""

    verified: list[Comment] = []
    excluded: list[str] = []
    seen: set[tuple[str, ...]] = set()
    normalized_creator_handle = normalize_handle(creator_handle)

    for index, comment in enumerate(comments):
        identity_key = (
            ("id", comment.id)
            if comment.id
            else ("content", comment.author_id or "", normalize_handle(comment.author_handle) or "", comment.text.strip())
        )
        if identity_key in seen:
            excluded.append(f"comment:{index}:duplicate")
            continue
        seen.add(identity_key)

        has_conflicting_ids = bool(creator_id and comment.author_id and creator_id != comment.author_id)
        id_matches = bool(creator_id and comment.author_id and creator_id == comment.author_id)
        handle_matches = bool(
            normalized_creator_handle
            and normalize_handle(comment.author_handle) == normalized_creator_handle
            and comment.is_creator_authored is True
            and comment.authorship_evidence
        )
        if has_conflicting_ids or not (id_matches or handle_matches):
            excluded.append(f"comment:{index}:author_not_verified")
            continue
        verified.append(comment)

    return verified, excluded


def text_segments(metadata: ReelMetadata, comments: Iterable[Comment]) -> list[TextSegment]:
    segments: list[TextSegment] = []
    if metadata.description.strip():
        segments.append(TextSegment("caption:0", EvidenceKind.CAPTION, metadata.description, metadata.canonical_url))
    for index, comment in enumerate(comments):
        if comment.text.strip():
            segments.append(TextSegment(
                f"creator_comment:{index}", EvidenceKind.CREATOR_COMMENT, comment.text,
                metadata.canonical_url, author_verified=True,
            ))
    return segments


def normalize_segments(segments: Iterable[TextSegment]) -> NormalizedText:
    normalized: list[str] = []
    evidence_ids: list[str] = []
    spans: dict[str, tuple[int, int]] = {}
    offset = 0
    for segment in segments:
        text = re.sub(r"[\t\r ]+", " ", segment.text).strip()
        text = re.sub(r"\n{3,}", "\n\n", text)
        if text:
            if normalized:
                offset += 2
            spans[segment.id] = (offset, offset + len(text))
            normalized.append(text)
            evidence_ids.append(segment.id)
            offset += len(text)
    return NormalizedText("\n\n".join(normalized), evidence_ids, spans)


def is_safe_http_url(url: str) -> bool:
    parsed = urlsplit(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
        return False
    hostname = parsed.hostname.casefold().rstrip(".")
    if hostname in {"localhost", "localhost.localdomain"} or hostname.endswith(".local"):
        return False
    try:
        address = ipaddress.ip_address(hostname)
    except ValueError:
        return True
    return not (address.is_private or address.is_loopback or address.is_link_local or address.is_reserved)


async def is_safe_public_destination(url: str) -> bool:
    """Reject unsafe literals and hostnames resolving to any non-public address."""
    if not is_safe_http_url(url):
        return False
    hostname = urlsplit(url).hostname
    if hostname is None:
        return False
    try:
        addresses = await asyncio.to_thread(
            socket.getaddrinfo, hostname, None, type=socket.SOCK_STREAM,
        )
    except OSError:
        return False
    if not addresses:
        return False
    for address in {entry[4][0] for entry in addresses}:
        parsed = ipaddress.ip_address(address)
        if not parsed.is_global or parsed.is_private or parsed.is_loopback or parsed.is_link_local or parsed.is_reserved:
            return False
    return True


_NON_RECIPE_HOST_SUFFIXES = (
    "youtube.com", "youtu.be", "instagram.com", "tiktok.com", "facebook.com", "fb.com", "fb.me", "fb.watch",
    "x.com", "twitter.com", "threads.net", "threads.com", "amzn.to", "amzn.eu", "a.co", "patreon.com",
    "spotify.com", "discord.gg", "discord.com", "podcasts.apple.com",
    "linktr.ee", "beacons.ai", "lnk.bio", "bio.link", "linkin.bio",
)
URL_IN_TEXT = re.compile(r"https?://[^\s<>()]+", re.IGNORECASE)
_RECIPE_WORDS = ("recipe", "przepis", "receta", "rezept", "recette", "ricetta", "receita")
_LINK_LABEL_WINDOW = 60


def _host_has_suffix(host: str, suffixes: Iterable[str]) -> bool:
    return any(host == suffix or host.endswith(f".{suffix}") for suffix in suffixes)


def is_non_recipe_host(url: str) -> bool:
    host = (urlsplit(url).hostname or "").casefold().rstrip(".")
    return _host_has_suffix(host, _NON_RECIPE_HOST_SUFFIXES) or "amazon" in host.split(".")


def _fold(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    return "".join(character for character in decomposed if not unicodedata.combining(character))


def _has_recipe_word(text: str) -> bool:
    folded = _fold(text)
    return any(word in folded for word in _RECIPE_WORDS)


def _link_labels(text: str) -> dict[str, str]:
    labels: dict[str, str] = {}
    previous_end = 0
    for match in URL_IN_TEXT.finditer(text):
        url = urlsplit(match.group(0).rstrip(".,;:!?) ]}"))._replace(fragment="").geturl()
        labels.setdefault(url, text[max(previous_end, match.start() - _LINK_LABEL_WINDOW):match.start()])
        previous_end = match.end()
    return labels


def _link_tier(url: str, label: str | None) -> int:
    if label is not None and _has_recipe_word(label):
        return 0
    segments = _fold(urlsplit(url).path).split("/")
    if any(segment.startswith(_RECIPE_WORDS) for segment in segments):
        return 1
    return 2


def rank_candidate_links(urls: list[str], text: str) -> list[str]:
    labels = _link_labels(text)
    return sorted(urls, key=lambda url: _link_tier(url, labels.get(url)))


def unique_safe_links(urls: Iterable[str], base_url: str, limit: int, text: str = "") -> tuple[list[str], list[str]]:
    candidates: list[str] = []
    skipped: list[str] = []
    seen: set[str] = set()
    for raw_url in urls:
        url = urljoin(base_url, raw_url.rstrip(".,;:!?)"))
        if not is_safe_http_url(url):
            skipped.append(f"link:{raw_url}:unsafe")
            continue
        canonical = urlsplit(url)._replace(fragment="").geturl()
        if canonical in seen:
            skipped.append(f"link:{canonical}:duplicate")
            continue
        seen.add(canonical)
        if is_non_recipe_host(canonical):
            skipped.append(f"link:{canonical}:non_recipe_host")
            continue
        candidates.append(canonical)

    ranked = rank_candidate_links(candidates, text)
    skipped.extend(f"link:{url}:limit" for url in ranked[limit:])
    return ranked[:limit], skipped
