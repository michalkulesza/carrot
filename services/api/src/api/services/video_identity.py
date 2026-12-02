from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import parse_qs, urlsplit

_INSTAGRAM_PATH = re.compile(r"^/(?:reel|reels|p|tv)/([A-Za-z0-9_-]+)")
_TIKTOK_PATH = re.compile(r"^/@[^/]+/video/(\d+)")
_YOUTUBE_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")
_YOUTUBE_PATH = re.compile(r"^/(shorts|live|embed)/([^/]+)/?$")
_YOUTUBE_HOSTS = {"youtube.com", "www.youtube.com", "m.youtube.com"}


@dataclass(frozen=True)
class VideoIdentity:
    platform: str
    video_id: str


def _host_is(url: str, domain: str) -> bool:
    host = (urlsplit(url.strip()).hostname or "").casefold().rstrip(".")
    return host == domain or host.endswith(f".{domain}")


def _youtube_parts(url: str) -> tuple[str, bool] | None:
    parts = urlsplit(url.strip())
    host = (parts.hostname or "").casefold().rstrip(".")
    if parts.scheme not in {"http", "https"}:
        return None

    candidate: str | None = None
    is_short = False
    if host == "youtu.be":
        candidate = parts.path.strip("/")
    elif host in _YOUTUBE_HOSTS:
        if parts.path.rstrip("/") == "/watch":
            candidate = (parse_qs(parts.query).get("v") or [None])[0]
        else:
            match = _YOUTUBE_PATH.match(parts.path)
            if match:
                candidate = match.group(2)
                is_short = match.group(1) == "shorts"

    if candidate and _YOUTUBE_ID.match(candidate):
        return candidate, is_short
    return None


def youtube_video_id(url: str) -> str | None:
    parts = _youtube_parts(url)
    return parts[0] if parts else None


def canonicalize_youtube_url(url: str) -> str | None:
    parts = _youtube_parts(url)
    if parts is None:
        return None
    video_id, is_short = parts
    return f"https://www.youtube.com/shorts/{video_id}" if is_short else f"https://www.youtube.com/watch?v={video_id}"


def video_identity(url: str) -> VideoIdentity | None:
    path = urlsplit(url.strip()).path

    if _host_is(url, "youtube.com") or _host_is(url, "youtu.be"):
        video_id = youtube_video_id(url)
        return VideoIdentity("youtube", video_id) if video_id else None

    if _host_is(url, "instagram.com"):
        match = _INSTAGRAM_PATH.match(path)
        return VideoIdentity("instagram", match.group(1)) if match else None

    if _host_is(url, "tiktok.com"):
        match = _TIKTOK_PATH.match(path)
        return VideoIdentity("tiktok", match.group(1)) if match else None

    return None


def tiktok_video_id_from_response(response: dict) -> str | None:
    detail = response.get("aweme_detail")
    candidates = (
        detail.get("aweme_id") if isinstance(detail, dict) else None,
        response.get("aweme_id"),
        response.get("id"),
    )
    for candidate in candidates:
        if candidate is not None and str(candidate).isdigit():
            return str(candidate)
    return None


def response_video_identity(url: str, response: dict) -> VideoIdentity | None:
    identity = video_identity(url)
    if identity is not None:
        return identity

    if _host_is(url, "tiktok.com"):
        video_id = tiktok_video_id_from_response(response)
        return VideoIdentity("tiktok", video_id) if video_id else None

    return None
