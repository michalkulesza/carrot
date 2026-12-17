import io
from dataclasses import dataclass
from urllib.parse import urljoin

import httpx
from PIL import Image

from api.services.safe_http import safe_async_client
from api.config import settings
from api.services.extraction_v2.sources import is_safe_public_destination

USER_AGENT = {"User-Agent": "Mozilla/5.0"}
BLOCKED_STATUSES = frozenset({403, 429, 503})
MAX_REDIRECTS = 5
MAX_IMAGE_BYTES = 20 * 1024 * 1024


class ImageFetchError(Exception):
    pass


class UnsafeImageUrl(ImageFetchError):
    """The URL (or a redirect hop) points at a private, loopback, link-local or otherwise non-public address."""


@dataclass(frozen=True)
class ImageProbe:
    proxy: str
    content_type: str


def _content_type(response: httpx.Response, default: str = "") -> str:
    return response.headers.get("content-type", default).split(";")[0].strip().casefold()


def _identifiable_image(data: bytes) -> bool:
    try:
        Image.open(io.BytesIO(data))
    except Exception:
        return False
    return True


def _is_image_body(response: httpx.Response) -> bool:
    content_type = _content_type(response)
    if content_type.startswith("image/"):
        return True
    if "html" in content_type:
        return False
    return _identifiable_image(response.content)


def _should_retry_residential(status: int, is_image: bool) -> bool:
    if not settings.residential_proxy_url:
        return False
    return status in BLOCKED_STATUSES or (status < 400 and not is_image)


async def _read_capped(response: httpx.Response) -> bytes:
    length = response.headers.get("content-length", "")
    if length.isdigit() and int(length) > MAX_IMAGE_BYTES:
        raise ImageFetchError("image exceeds size limit")
    body = bytearray()
    async for chunk in response.aiter_bytes():
        body.extend(chunk)
        if len(body) > MAX_IMAGE_BYTES:
            raise ImageFetchError("image exceeds size limit")
    return bytes(body)


async def _get(url: str, proxy: str) -> httpx.Response:
    """GET following redirects by hand (every hop checked against private/internal destinations), body size-capped."""
    current = url
    async with safe_async_client(proxy or None, follow_redirects=False, timeout=15) as client:
        for _ in range(MAX_REDIRECTS + 1):
            if not await is_safe_public_destination(current):
                raise UnsafeImageUrl("URL does not resolve to a public destination")
            async with client.stream("GET", current, headers=USER_AGENT) as response:
                location = response.headers.get("location") if response.is_redirect else None
                if location:
                    current = urljoin(current, location)
                    continue
                body = await _read_capped(response)
                # The body is already decoded, so drop headers that would make httpx decode or length-check it again.
                headers = [
                    (key, value) for key, value in response.headers.multi_items()
                    if key.casefold() not in {"content-encoding", "content-length", "transfer-encoding"}
                ]
                return httpx.Response(response.status_code, headers=headers, content=body, request=response.request)
    raise ImageFetchError("too many redirects")


async def fetch_image(url: str) -> httpx.Response:
    """GET an image via the outbound proxy, retrying once via the residential proxy when blocked or served a non-image."""
    response = await _get(url, settings.outbound_proxy_url)
    if _should_retry_residential(response.status_code, response.status_code < 400 and _is_image_body(response)):
        response = await _get(url, settings.residential_proxy_url)

    response.raise_for_status()
    if not _is_image_body(response):
        raise ImageFetchError(f"response is not an image (content-type {_content_type(response) or 'missing'})")
    return response


async def _head(url: str, proxy: str) -> httpx.Response:
    """HEAD following redirects by hand so every hop is checked against private/internal destinations."""
    current = url
    async with safe_async_client(proxy or None, timeout=10, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            if not await is_safe_public_destination(current):
                raise UnsafeImageUrl("URL does not resolve to a public destination")
            response = await client.head(current, headers=USER_AGENT)
            location = response.headers.get("location") if response.is_redirect else None
            if not location:
                return response
            current = urljoin(current, location)
    raise ImageFetchError("too many redirects")


def _head_is_image(response: httpx.Response) -> bool:
    return _content_type(response, "image/jpeg").startswith("image/")


async def probe_image(url: str) -> ImageProbe:
    """HEAD an image to pick the proxy that can reach it, falling back once to the residential proxy."""
    response = await _head(url, settings.outbound_proxy_url)
    proxy = settings.outbound_proxy_url
    if _should_retry_residential(response.status_code, _head_is_image(response)):
        response = await _head(url, settings.residential_proxy_url)
        proxy = settings.residential_proxy_url

    if response.status_code in BLOCKED_STATUSES or not _head_is_image(response):
        raise ImageFetchError("URL is not an image")
    return ImageProbe(proxy=proxy, content_type=_content_type(response, "image/jpeg"))
