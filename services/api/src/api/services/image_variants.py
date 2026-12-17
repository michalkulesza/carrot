"""Width-resized WebP variants of proxied images, cached in R2 under image-variants/<sha256(url)>-<w>.webp."""
import hashlib
import io
import logging
from collections import OrderedDict

from anyio import to_thread
from PIL import Image, ImageOps

from api.config import settings
from api.services import r2
import api.services.image_resize  # noqa: F401  (registers the HEIF decoder)

log = logging.getLogger(__name__)

VARIANT_WIDTHS = frozenset({160, 320, 640, 1280})
WEBP_QUALITY = 78
MAX_SOURCE_PIXELS = 60_000_000
KNOWN_KEYS_MAX = 20_000

_known_keys: OrderedDict[str, None] = OrderedDict()


def variant_key(url: str, width: int) -> str:
    return f"image-variants/{hashlib.sha256(url.encode()).hexdigest()}-{width}.webp"


def variant_public_url(key: str) -> str:
    return f"{settings.r2_public_url.rstrip('/')}/{key}"


def cache_enabled() -> bool:
    return bool(settings.r2_configured and settings.r2_public_url)


def _remember(key: str) -> None:
    _known_keys[key] = None
    _known_keys.move_to_end(key)
    while len(_known_keys) > KNOWN_KEYS_MAX:
        _known_keys.popitem(last=False)


def _head(key: str) -> bool:
    from botocore.exceptions import ClientError

    try:
        r2._s3_client().head_object(Bucket=settings.r2_bucket_name, Key=key)
    except ClientError as exc:
        if str(exc.response.get("Error", {}).get("Code")) not in {"404", "NoSuchKey", "NotFound"}:
            log.warning("R2 variant HEAD failed: %s", type(exc).__name__)
        return False
    except Exception as exc:
        log.warning("R2 variant HEAD failed: %s", type(exc).__name__)
        return False
    return True


async def variant_exists(key: str) -> bool:
    if key in _known_keys:
        _known_keys.move_to_end(key)
        return True
    if not await to_thread.run_sync(_head, key):
        return False
    _remember(key)
    return True


def _put(key: str, body: bytes) -> None:
    r2._s3_client().put_object(
        Bucket=settings.r2_bucket_name,
        Key=key,
        Body=body,
        ContentType="image/webp",
        CacheControl="public, max-age=31536000, immutable",
    )


async def store_variant(key: str, body: bytes) -> None:
    """Best-effort upload; a failed upload only costs a re-resize next time."""
    try:
        await to_thread.run_sync(_put, key, body)
    except Exception as exc:
        log.warning("R2 variant upload failed: %s", type(exc).__name__)
        return
    _remember(key)


def resize_to_webp(data: bytes, width: int) -> bytes:
    """Decode, fix orientation, shrink to at most `width` wide (never upscale) and encode WebP. Raises on undecodable input."""
    img = Image.open(io.BytesIO(data))
    if img.width * img.height > MAX_SOURCE_PIXELS:
        raise ValueError("image has too many pixels")
    img.seek(0)  # animated images: first frame only
    img = ImageOps.exif_transpose(img)
    has_alpha = img.mode in {"RGBA", "LA", "PA"} or "transparency" in img.info
    img = img.convert("RGBA" if has_alpha else "RGB")
    img.thumbnail((width, 1_000_000), Image.LANCZOS)
    buf = io.BytesIO()
    img.save(buf, format="WEBP", quality=WEBP_QUALITY)
    return buf.getvalue()


async def resize_to_webp_async(data: bytes, width: int) -> bytes:
    return await to_thread.run_sync(resize_to_webp, data, width)
