import asyncio
import hashlib
import hmac
import time
from collections.abc import AsyncIterator
from contextlib import AsyncExitStack, asynccontextmanager
from datetime import datetime, timezone
from urllib.parse import urlencode, urljoin

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse, Response, StreamingResponse
from starlette.background import BackgroundTask

from api.services.safe_http import safe_async_client
from api import signing_keys
from api.services.extraction_v2.sources import is_safe_public_destination
from api.services.image_fetch import (
    MAX_REDIRECTS, USER_AGENT, ImageFetchError, ImageProbe, UnsafeImageUrl, probe_image,
)
from api.services import image_variants
from api.services.image_resize import resize_jpeg
from api.services.r2 import SMALL_QUALITY, SMALL_WIDTH
from api.user_limits import IMAGE_PROXY, enforce_user_limits
from api.users import User, fastapi_users_instance

router = APIRouter(prefix="/proxy", tags=["proxy"])

# Proxied external images can change at the source; only our own R2 variants are immutable.
EXTERNAL_CACHE = "public, max-age=86400"
IMMUTABLE_CACHE = "public, max-age=31536000, immutable"
MAX_RESIZE_SOURCE_BYTES = 20 * 1024 * 1024
MAX_STREAM_BYTES = 20 * 1024 * 1024
MAX_FETCH_SECONDS = 30
FETCH_TIMEOUT = httpx.Timeout(15, connect=10)
# Proxied bytes are served from the app's own origin: never let a browser sniff or run them (e.g. scripted SVG).
SAFE_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
}

_optional_user = fastapi_users_instance.current_user(active=True, optional=True)


def _signature(url: str, expires: int) -> str:
    message = f"image-proxy:{expires}:{url}".encode()
    return hmac.new(signing_keys.derive_key(signing_keys.IMAGE_PROXY).encode(), message, hashlib.sha256).hexdigest()


def signed_proxy_path(url: str, expires_at: datetime) -> str:
    """Relative proxy URL usable without a session (public share pages) until expires_at; naive datetimes are UTC."""
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    expires = int(expires_at.timestamp())
    return f"/api/proxy/image?{urlencode({'url': url, 'exp': expires, 'sig': _signature(url, expires)})}"


def _valid_signature(url: str, exp: int | None, sig: str | None) -> bool:
    if exp is None or not sig or exp < time.time():
        return False
    return hmac.compare_digest(sig, _signature(url, exp))


async def _authorize(
    request: Request, url: str, exp: int | None = None, sig: str | None = None,
    user: User | None = Depends(_optional_user),
) -> None:
    """Signed-in users (cookie or bearer) may proxy any public image; everyone else needs a server-issued signature."""
    if user is None and not _valid_signature(url, exp, sig):
        raise HTTPException(status_code=401, detail="Unauthorized")
    enforce_user_limits(IMAGE_PROXY, request, user.id if user else None)


@asynccontextmanager
async def _open_image(url: str, proxy: str) -> AsyncIterator[httpx.Response]:
    """Stream a GET, following redirects by hand so every hop is re-checked against private/internal destinations."""
    current = url
    async with safe_async_client(proxy or None, timeout=FETCH_TIMEOUT, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            if not await is_safe_public_destination(current):
                raise HTTPException(status_code=403, detail="URL not allowed")
            async with client.stream("GET", current, headers=USER_AGENT) as response:
                location = response.headers.get("location") if response.is_redirect else None
                if location:
                    current = urljoin(current, location)
                    continue
                response.raise_for_status()
                yield response
                return
    raise HTTPException(status_code=502, detail="Too many redirects")


def _reject_declared_oversize(response: httpx.Response, max_bytes: int) -> None:
    length = response.headers.get("content-length", "")
    if length.isdigit() and int(length) > max_bytes:
        raise HTTPException(status_code=413, detail="Image too large")


def _image_content_type(response: httpx.Response) -> str:
    content_type = response.headers.get("content-type", "").split(";")[0].strip().casefold()
    if not content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="URL is not an image")
    return content_type


async def _capped_chunks(response: httpx.Response, max_bytes: int) -> AsyncIterator[bytes]:
    """Yield the body, aborting once it exceeds max_bytes or takes longer than MAX_FETCH_SECONDS overall."""
    deadline = time.monotonic() + MAX_FETCH_SECONDS
    size = 0
    async for chunk in response.aiter_bytes(8192):
        size += len(chunk)
        if size > max_bytes:
            raise HTTPException(status_code=413, detail="Image too large")
        if time.monotonic() > deadline:
            raise HTTPException(status_code=504, detail="Image fetch timed out")
        yield chunk


async def _download_capped(url: str, probe: ImageProbe) -> bytes:
    data, _content_type = await _download_capped_typed(url, probe)
    return data


async def _download_capped_typed(url: str, probe: ImageProbe) -> tuple[bytes, str]:
    async with _open_image(url, probe.proxy) as response:
        _reject_declared_oversize(response, MAX_RESIZE_SOURCE_BYTES)
        data = b"".join([chunk async for chunk in _capped_chunks(response, MAX_RESIZE_SOURCE_BYTES)])
        return data, _image_content_type(response)


async def _variant_response(url: str, width: int, probe: ImageProbe) -> Response:
    """Resize to WebP, cache the result in R2; undecodable images are returned as-is."""
    data, content_type = await _download_capped_typed(url, probe)
    try:
        body = await image_variants.resize_to_webp_async(data, width)
    except Exception:
        return Response(content=data, media_type=content_type, headers={"Cache-Control": IMMUTABLE_CACHE, **SAFE_HEADERS})
    if image_variants.cache_enabled():
        await image_variants.store_variant(image_variants.variant_key(url, width), body)
    return Response(content=body, media_type="image/webp", headers={"Cache-Control": IMMUTABLE_CACHE, **SAFE_HEADERS})


async def _resized_response(url: str, probe: ImageProbe) -> Response:
    data = await _download_capped(url, probe)
    try:
        body = await asyncio.to_thread(resize_jpeg, data, SMALL_WIDTH, SMALL_QUALITY)
    except Exception:
        raise HTTPException(status_code=422, detail="Unsupported image")
    return Response(
        content=body, media_type="image/jpeg", headers={"Cache-Control": EXTERNAL_CACHE, **SAFE_HEADERS},
    )


async def _streamed_response(url: str, probe: ImageProbe) -> StreamingResponse:
    # Open upstream before responding so unsafe redirects, errors, oversize and non-images become proper statuses.
    stack = AsyncExitStack()
    try:
        response = await stack.enter_async_context(_open_image(url, probe.proxy))
        _reject_declared_oversize(response, MAX_STREAM_BYTES)
        content_type = _image_content_type(response)
    except BaseException:
        await stack.aclose()
        raise

    async def body() -> AsyncIterator[bytes]:
        try:
            async for chunk in _capped_chunks(response, MAX_STREAM_BYTES):
                yield chunk
        finally:
            await stack.aclose()

    return StreamingResponse(
        body(),
        media_type=content_type,
        headers={"Cache-Control": EXTERNAL_CACHE, **SAFE_HEADERS},
        background=BackgroundTask(stack.aclose),
    )


@router.get("/image", dependencies=[Depends(_authorize)])
async def proxy_image(url: str, w: int | None = None) -> Response:
    if w is not None and w != SMALL_WIDTH and w not in image_variants.VARIANT_WIDTHS:
        raise HTTPException(status_code=422, detail=f"w must be one of {sorted(image_variants.VARIANT_WIDTHS)}")
    variant = w in image_variants.VARIANT_WIDTHS
    if variant and image_variants.cache_enabled():
        # A cached variant only exists for a URL that already passed the checks below.
        key = image_variants.variant_key(url, w)
        if await image_variants.variant_exists(key):
            return RedirectResponse(
                image_variants.variant_public_url(key), status_code=302, headers={"Cache-Control": IMMUTABLE_CACHE},
            )
    if not await is_safe_public_destination(url):
        raise HTTPException(status_code=403, detail="URL not allowed")

    try:
        probe = await probe_image(url)
    except UnsafeImageUrl:
        raise HTTPException(status_code=403, detail="URL not allowed")
    except ImageFetchError:
        raise HTTPException(status_code=400, detail="URL is not an image")
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Failed to fetch image")

    try:
        if variant:
            return await _variant_response(url, w, probe)
        if w is not None:
            return await _resized_response(url, probe)
        return await _streamed_response(url, probe)
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail="Failed to fetch image")
