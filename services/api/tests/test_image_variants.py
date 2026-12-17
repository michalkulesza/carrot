import io
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from api.config import settings
from api.routes import proxy
from api.services import image_variants, r2
from api.services.extraction_v2.sources import is_safe_http_url
from api.services.image_fetch import ImageProbe

URL = "https://cdn.example/photo.jpg"
R2_URL = "https://pub-abc.r2.dev/thumbnails/r/x.jpg"


def _jpeg(width: int, height: int = 100, orientation: int | None = None) -> bytes:
    img = Image.new("RGB", (width, height), "red")
    exif = Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


def _image(data: bytes) -> Image.Image:
    return Image.open(io.BytesIO(data))


@pytest.fixture(autouse=True)
def clean_known_keys():
    image_variants._known_keys.clear()
    yield
    image_variants._known_keys.clear()


@pytest.fixture
def source(monkeypatch):
    state = {"body": _jpeg(1000, 500), "content_type": "image/jpeg", "fetches": 0}

    async def probe(_url):
        return ImageProbe(proxy="", content_type=state["content_type"])

    def handler(_request):
        state["fetches"] += 1
        return httpx.Response(200, content=state["body"], headers={"content-type": state["content_type"]})

    async def resolves_public(url):
        return is_safe_http_url(url)

    real = httpx.AsyncClient
    monkeypatch.setattr(proxy, "is_safe_public_destination", resolves_public)
    monkeypatch.setattr(proxy, "probe_image", probe)
    monkeypatch.setattr(proxy.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **{**kw, "proxy": None}))
    return state


@pytest.fixture
def s3(monkeypatch):
    from botocore.exceptions import ClientError

    client = Mock()
    client.head_object.side_effect = ClientError({"Error": {"Code": "404"}}, "HeadObject")
    monkeypatch.setattr(r2, "_s3_client", lambda: client)
    monkeypatch.setattr(settings, "r2_endpoint_url", "https://r2.example")
    monkeypatch.setattr(settings, "r2_access_key_id", "id")
    monkeypatch.setattr(settings, "r2_secret_access_key", "secret")
    monkeypatch.setattr(settings, "r2_bucket_name", "bucket")
    monkeypatch.setattr(settings, "r2_public_url", "https://images.example")
    return client


@pytest.mark.asyncio
@pytest.mark.parametrize("w", [0, 100, 200, 399, 800, 2000, -1])
async def test_rejects_widths_outside_allowlist(source, w) -> None:
    with pytest.raises(Exception) as exc:
        await proxy.proxy_image(URL, w=w)

    assert exc.value.status_code == 422
    assert source["fetches"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("w", [160, 320, 640, 1280])
async def test_allowed_widths_return_webp_with_aspect_ratio(source, w) -> None:
    source["body"] = _jpeg(2000, 1000)

    response = await proxy.proxy_image(URL, w=w)

    assert response.media_type == "image/webp"
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    image = _image(response.body)
    assert image.format == "WEBP"
    assert image.size == (w, w // 2)


@pytest.mark.asyncio
async def test_never_upscales(source) -> None:
    source["body"] = _jpeg(100, 50)

    response = await proxy.proxy_image(URL, w=640)

    assert _image(response.body).size == (100, 50)


@pytest.mark.asyncio
async def test_applies_exif_rotation(source) -> None:
    source["body"] = _jpeg(1600, 400, orientation=6)  # rotated 90deg: displayed 400x1600

    response = await proxy.proxy_image(URL, w=320)

    assert _image(response.body).size == (320, 1280)


@pytest.mark.asyncio
async def test_miss_uploads_variant_to_r2_and_returns_bytes(source, s3) -> None:
    response = await proxy.proxy_image(URL, w=320)

    assert response.status_code == 200
    put = s3.put_object.call_args.kwargs
    assert put["Key"] == image_variants.variant_key(URL, 320)
    assert put["Key"].startswith("image-variants/") and put["Key"].endswith("-320.webp")
    assert put["ContentType"] == "image/webp"
    assert put["Body"] == response.body


@pytest.mark.asyncio
async def test_hit_redirects_to_r2_variant_without_fetching(source, s3) -> None:
    s3.head_object.side_effect = None  # exists

    response = await proxy.proxy_image(URL, w=320)

    assert response.status_code == 302
    assert response.headers["location"] == f"https://images.example/{image_variants.variant_key(URL, 320)}"
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert source["fetches"] == 0
    s3.put_object.assert_not_called()


@pytest.mark.asyncio
async def test_known_key_skips_head(source, s3) -> None:
    s3.head_object.side_effect = None
    await proxy.proxy_image(URL, w=320)
    await proxy.proxy_image(URL, w=320)

    assert s3.head_object.call_count == 1


@pytest.mark.asyncio
async def test_upload_failure_still_serves_bytes(source, s3) -> None:
    s3.put_object.side_effect = RuntimeError("boom")

    response = await proxy.proxy_image(URL, w=320)

    assert response.status_code == 200 and response.media_type == "image/webp"


@pytest.mark.asyncio
async def test_without_r2_returns_bytes_and_skips_cache(source, monkeypatch) -> None:
    monkeypatch.setattr(settings, "r2_endpoint_url", "")
    monkeypatch.setattr(settings, "r2_public_url", "")

    response = await proxy.proxy_image(URL, w=320)

    assert response.media_type == "image/webp"


@pytest.mark.asyncio
async def test_r2_public_url_as_source_is_allowed(source, s3) -> None:
    response = await proxy.proxy_image(R2_URL, w=160)

    assert response.media_type == "image/webp"
    assert s3.put_object.call_args.kwargs["Key"] == image_variants.variant_key(R2_URL, 160)


@pytest.mark.asyncio
async def test_non_image_decode_falls_back_to_original(source, s3) -> None:
    source["body"] = b"<svg xmlns='http://www.w3.org/2000/svg'/>"
    source["content_type"] = "image/svg+xml"

    response = await proxy.proxy_image(URL, w=320)

    assert response.body == source["body"]
    assert response.media_type == "image/svg+xml"
    s3.put_object.assert_not_called()


@pytest.mark.asyncio
async def test_decompression_bomb_falls_back(source, monkeypatch) -> None:
    monkeypatch.setattr(image_variants, "MAX_SOURCE_PIXELS", 10)

    response = await proxy.proxy_image(URL, w=320)

    assert response.body == source["body"]


@pytest.fixture
def client(source):
    app = FastAPI()
    app.include_router(proxy.router, prefix="/api")
    app.dependency_overrides[proxy._optional_user] = lambda: None
    with TestClient(app, follow_redirects=False) as test_client:
        yield test_client


def test_signed_public_path_accepts_w_without_resigning(client, source) -> None:
    source["body"] = _jpeg(1000, 500)
    path = proxy.signed_proxy_path(URL, datetime.utcnow() + timedelta(days=1))

    response = client.get(f"{path}&w=320")

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/webp"
    assert _image(response.content).size == (320, 160)


def test_signed_path_with_w_still_requires_valid_signature(client) -> None:
    path = proxy.signed_proxy_path(URL, datetime.utcnow() - timedelta(seconds=1))

    assert client.get(f"{path}&w=320").status_code == 401
    assert client.get("/api/proxy/image", params={"url": URL, "w": 320}).status_code == 401
