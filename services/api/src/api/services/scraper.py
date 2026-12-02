from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

import httpx

from api.config import settings
from api.services.video_identity import tiktok_video_id_from_response, youtube_video_id
from api.services.video_titles import clean_youtube_title

log = logging.getLogger(__name__)

_BASE = "https://api.scrapecreators.com"
_URL_RE = re.compile(r"https?://[^\s]+")
_MAX_SCRAPER_RESPONSE_BYTES = 4 * 1024 * 1024
_DEFAULT_TIMEOUT = httpx.Timeout(20, connect=8)
_TRANSCRIPT_TIMEOUT = httpx.Timeout(60, connect=8)
_YOUTUBE_CACHE_MAX_AGE = "30d"


class ScrapeCreatorsHttpError(httpx.HTTPStatusError):
    def __init__(self, response: httpx.Response, endpoint: str) -> None:
        super().__init__(
            f"ScrapeCreators {endpoint} request failed with status {response.status_code}",
            request=response.request,
            response=response,
        )
        self.endpoint = endpoint


@dataclass(frozen=True)
class YoutubeTranscript:
    text: str
    language: str | None


@dataclass
class ReelMetadata:
    source_url: str
    canonical_url: str
    description: str
    thumbnail_url: str | None
    creator_handle: str | None
    video_url: str | None
    creator_id: str | None = None
    linked_urls: list[str] = field(default_factory=list)
    raw_response: dict = field(default_factory=dict)
    comments: list[dict] = field(default_factory=list)
    video_id: str | None = None
    duration_ms: int | None = None
    transcript: str | None = None
    speech_detected: bool | None = None
    language: str | None = None
    title: str | None = None


_VTT_TIMING = re.compile(r"^\s*(?:\d+:)?\d{2}:\d{2}[.,]\d{3}\s+-->")
_VTT_TAG = re.compile(r"<[^>]*>")


def vtt_to_text(vtt: str) -> str | None:
    lines: list[str] = []
    for block in re.split(r"\r?\n\s*\r?\n", vtt.replace("\ufeff", "")):
        block_lines = [line.strip() for line in block.splitlines() if line.strip()]
        if not block_lines or block_lines[0].startswith(("WEBVTT", "NOTE", "STYLE", "REGION")):
            continue
        timing = next((index for index, line in enumerate(block_lines) if _VTT_TIMING.match(line)), None)
        if timing is None:
            continue
        for line in block_lines[timing + 1:]:
            text = _VTT_TAG.sub("", line).strip()
            if text and (not lines or lines[-1] != text):
                lines.append(text)
    return " ".join(lines) or None


def _json_object(value: object) -> dict:
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except ValueError:
            return {}
    return value if isinstance(value, dict) else {}


def _speech_detected(detail: dict) -> bool | None:
    meta = _json_object((detail.get("video") or {}).get("meta"))
    metrics = _json_object(_json_object(meta.get("VolumeInfoJson")).get("Metrics"))
    speech_ratio = _json_object(metrics.get("AEDInfo")).get("SpeechRatio")
    has_human_voice = (detail.get("music") or {}).get("has_human_voice")
    if isinstance(speech_ratio, bool) or not isinstance(speech_ratio, (int, float)):
        return None
    if speech_ratio == 0 and has_human_voice is False:
        return False
    return None


def _jpeg_first(urls: object) -> str | None:
    candidates = [item for item in urls if isinstance(item, str)] if isinstance(urls, list) else []
    for candidate in candidates:
        if urlsplit(candidate).path.lower().endswith((".jpeg", ".jpg")):
            return candidate
    return candidates[0] if candidates else None


def _first_url(address: object) -> str | None:
    urls = (address or {}).get("url_list") if isinstance(address, dict) else None
    return next((item for item in urls if isinstance(item, str)), None) if isinstance(urls, list) else None


def _caption_language(detail: dict) -> str | None:
    infos = (detail.get("video") or {}).get("cla_info", {}) or {}
    tracks = infos.get("caption_infos") if isinstance(infos, dict) else None
    track = next((item for item in tracks or [] if isinstance(item, dict) and item.get("language_code")), None)
    language = track["language_code"] if track else detail.get("desc_language")
    return language if isinstance(language, str) and language else None


def _is_youtube_host(url: str) -> bool:
    host = (urlsplit(url.strip()).hostname or "").casefold().rstrip(".")
    return host in {"youtu.be", "youtube.com"} or host.endswith(".youtube.com")


def _platform_for_url(url: str) -> str:
    if _is_youtube_host(url):
        return "youtube"
    return "tiktok" if "tiktok.com" in url else "instagram"


def _string(value: object) -> str | None:
    return value.strip() or None if isinstance(value, str) else None


def _youtube_thumbnail(value: object) -> str | None:
    if isinstance(value, list):
        return next((found for item in value if (found := _youtube_thumbnail(item))), None)
    if isinstance(value, dict):
        return _string(value.get("url"))
    return _string(value)


def _youtube_links(description: str, links: object) -> list[str]:
    declared = [
        _string(item.get("url") if isinstance(item, dict) else item)
        for item in (links if isinstance(links, list) else [])
    ]
    return list(dict.fromkeys([link for link in declared if link] + _URL_RE.findall(description)))


def _youtube_canonical_url(data: dict, url: str) -> str:
    video_id = _string(data.get("id")) or youtube_video_id(url)
    if not video_id:
        return url
    if data.get("type") == "short":
        return f"https://www.youtube.com/shorts/{video_id}"
    return f"https://www.youtube.com/watch?v={video_id}"


def _parse_youtube_response(data: dict, url: str) -> ReelMetadata:
    title = _string(data.get("title")) or ""
    body = _string(data.get("description")) or ""
    description = f"{title}\n\n{body}".strip()
    channel = data.get("channel") if isinstance(data.get("channel"), dict) else {}
    uploader = data.get("uploader") if isinstance(data.get("uploader"), dict) else {}
    handle = _string(channel.get("handle")) or _string(uploader.get("author"))
    creator_id = _string(channel.get("id")) or _string(uploader.get("channelId"))
    duration = data.get("durationMs")

    return ReelMetadata(
        source_url=url,
        canonical_url=_youtube_canonical_url(data, url),
        description=description,
        thumbnail_url=_youtube_thumbnail(data.get("thumbnail")),
        creator_handle=handle.removeprefix("@") if handle else None,
        creator_id=creator_id,
        video_url=None,
        linked_urls=_youtube_links(body, data.get("descriptionLinks")),
        raw_response=data,
        comments=[],
        video_id=_string(data.get("id")) or youtube_video_id(url),
        duration_ms=duration if isinstance(duration, int) and not isinstance(duration, bool) else None,
        title=clean_youtube_title(title),
    )


def parse_scrapecreators_reel_response(data: dict, url: str) -> ReelMetadata:
    platform = _platform_for_url(url)
    if platform == "youtube":
        return _parse_youtube_response(data, url)

    video_id = duration_ms = transcript = speech_detected = language = None
    if platform == "tiktok" and isinstance(data.get("aweme_detail"), dict):
        detail = data["aweme_detail"]
        video = detail.get("video") or {}
        author = detail.get("author") or {}
        description = detail.get("desc") or ""
        thumbnail_url = _jpeg_first((video.get("cover") or {}).get("url_list"))
        creator_handle = author.get("unique_id")
        creator_id = author.get("uid") or detail.get("author_user_id")
        video_url = _first_url(video.get("play_addr"))
        canonical_url = detail.get("url") or url
        video_id = tiktok_video_id_from_response(data)
        duration = video.get("duration")
        duration_ms = duration if isinstance(duration, int) and not isinstance(duration, bool) else None
        raw_transcript = data.get("transcript")
        transcript = vtt_to_text(raw_transcript) if isinstance(raw_transcript, str) else None
        speech_detected = _speech_detected(detail)
        language = _caption_language(detail)
    elif platform == "tiktok":
        description = data.get("desc", "") or ""
        thumbnail_url = data.get("cover", data.get("dynamicCover"))
        creator_handle = (data.get("author") or {}).get("uniqueId")
        creator_id = (data.get("author") or {}).get("id") or (data.get("author") or {}).get("uid")
        video_url = data.get("video_url") or data.get("play") or (data.get("video") or {}).get("playAddr")
        canonical_url = url
    else:
        media = (data.get("data") or {}).get("xdt_shortcode_media") or {}
        edges = (media.get("edge_media_to_caption") or {}).get("edges") or []
        description = edges[0]["node"]["text"] if edges else ""
        thumbnail_url = media.get("thumbnail_src") or media.get("display_url")
        creator_handle = (media.get("owner") or {}).get("username")
        creator_id = (media.get("owner") or {}).get("id") or (media.get("owner") or {}).get("pk")
        video_url = media.get("video_url") or data.get("video_url")
        canonical_url = url

    linked_urls = _URL_RE.findall(description)

    comments = data.get("comments") or (data.get("data") or {}).get("comments") or []
    if not comments and platform == "instagram":
        media = (data.get("data") or {}).get("xdt_shortcode_media") or {}
        comment_edges = (media.get("edge_media_to_parent_comment") or {}).get("edges") or []
        comments = comment_edges
    if isinstance(comments, dict):
        comments = comments.get("edges") or comments.get("items") or []
    normalized_comments = []
    for item in comments if isinstance(comments, list) else []:
        node = item.get("node", item) if isinstance(item, dict) else {}
        if not isinstance(node, dict):
            continue
        author = node.get("owner") or node.get("user") or node.get("author") or {}
        if not isinstance(author, dict):
            author = {}
        text = node.get("text") or node.get("comment") or node.get("content")
        if not isinstance(text, str) or not text.strip():
            continue
        normalized_comments.append({
            "id": str(node.get("id")) if node.get("id") is not None else None,
            "parent_comment_id": str(node.get("parent_comment_id")) if node.get("parent_comment_id") is not None else None,
            "author_id": str(author.get("id") or author.get("pk") or "") or None,
            "author_handle": author.get("username") or author.get("uniqueId") or author.get("handle"),
            "text": text,
            "is_creator_authored": next((node[key] for key in ("is_owner", "is_creator", "author_is_owner") if isinstance(node.get(key), bool)), None),
            "authorship_evidence": "provider_creator_flag" if any(isinstance(node.get(key), bool) for key in ("is_owner", "is_creator", "author_is_owner")) else "provider_comment_author_id" if author.get("id") or author.get("pk") else None,
        })

    return ReelMetadata(
        source_url=url,
        canonical_url=canonical_url,
        description=description,
        thumbnail_url=thumbnail_url,
        creator_handle=creator_handle,
        creator_id=str(creator_id) if creator_id is not None else None,
        video_url=video_url if isinstance(video_url, str) else None,
        linked_urls=linked_urls,
        raw_response=data,
        comments=normalized_comments,
        video_id=video_id,
        duration_ms=duration_ms,
        transcript=transcript,
        speech_detected=speech_detected,
        language=language,
    )


class ScrapeCreatorsClient:
    def __init__(self) -> None:
        self._headers = {
            "x-api-key": settings.scrapecreators_api_key,
            "x-cache-max-age": "30d",
        }

    async def _get(
        self, endpoint: str, url: str, extra_params: dict[str, str] | None = None,
        timeout: httpx.Timeout = _DEFAULT_TIMEOUT,
    ) -> dict:
        async with httpx.AsyncClient(timeout=timeout) as client:
            async with client.stream("GET", endpoint, headers=self._headers, params={"url": url, **(extra_params or {})}) as response:
                if response.is_error:
                    await response.aread()
                    raise ScrapeCreatorsHttpError(response, endpoint)
                content_length = response.headers.get("content-length")
                if content_length and int(content_length) > _MAX_SCRAPER_RESPONSE_BYTES:
                    raise ValueError("ScrapeCreators response exceeds size limit")
                chunks = []
                size = 0
                async for chunk in response.aiter_bytes():
                    size += len(chunk)
                    if size > _MAX_SCRAPER_RESPONSE_BYTES:
                        raise ValueError("ScrapeCreators response exceeds size limit")
                    chunks.append(chunk)
                response._content = b"".join(chunks)
        if response.is_error:
            raise ScrapeCreatorsHttpError(response, endpoint)
        return response.json()

    async def fetch_reel(self, url: str) -> ReelMetadata:
        platform = _platform_for_url(url)
        if platform == "youtube":
            data = await self._get(f"{_BASE}/v1/youtube/video", url, {"cache_max_age": _YOUTUBE_CACHE_MAX_AGE})
        elif platform == "tiktok":
            data = await self._get(f"{_BASE}/v2/tiktok/video", url, {"get_transcript": "true"})
        else:
            data = await self._get(f"{_BASE}/v1/instagram/post", url)

        return parse_scrapecreators_reel_response(data, url)

    async def fetch_youtube_transcript(self, url: str, *, language: str | None = None) -> YoutubeTranscript | None:
        params = {"cache_max_age": _YOUTUBE_CACHE_MAX_AGE, **({"language": language} if language else {})}
        data = await self._get(f"{_BASE}/v1/youtube/video/transcript", url, params, timeout=_TRANSCRIPT_TIMEOUT)
        text = _string(data.get("transcript_only_text"))
        if text is None:
            return None
        return YoutubeTranscript(text=text, language=_string(data.get("language")))


scraper = ScrapeCreatorsClient()
