import socket
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from api.routes import proxy
from api.services.extraction_v2 import sources
from api.services import image_fetch
from api.services.image_fetch import ImageProbe

PUBLIC_IP = "93.184.216.34"
IMAGE_URL = "https://cdn.example/a.jpg"

# Fake resolver: public CDN, a rebinding host that resolves internally, and the
# numeric spellings of 127.0.0.1 that libc's inet_aton accepts.
RESOLVES = {
    "cdn.example": PUBLIC_IP,
    "rebind.example": "10.0.0.5",
    "metadata.example": "169.254.169.254",
    "dualstack.example": "::1",
    "2130706433": "127.0.0.1",
    "0x7f000001": "127.0.0.1",
    "0177.0.0.1": "127.0.0.1",
}


def _getaddrinfo(host, *_args, **_kwargs):
    if host not in RESOLVES:
        raise socket.gaierror("unknown host")
    ip = RESOLVES[host]
    family = socket.AF_INET6 if ":" in ip else socket.AF_INET
    return [(family, socket.SOCK_STREAM, 6, "", (ip, 0))]


@pytest.fixture
def network(monkeypatch):
    """Mock DNS + HTTP. `routes` maps URL -> httpx.Response; `requested` records every URL actually fetched."""
    monkeypatch.setattr(sources.socket, "getaddrinfo", _getaddrinfo)
    state = SimpleNamespace(routes={}, requested=[])

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        state.requested.append(url)
        response = state.routes.get(url)
        return response if response is not None else httpx.Response(404)

    real = httpx.AsyncClient
    monkeypatch.setattr(
        proxy.httpx, "AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(handler), **{**kw, "proxy": None}),
    )
    return state


def _jpeg(body: bytes = b"\xff\xd8jpeg") -> httpx.Response:
    return httpx.Response(200, content=body, headers={"content-type": "image/jpeg"})


def _redirect(location: str) -> httpx.Response:
    return httpx.Response(302, headers={"location": location})


async def _body(response) -> bytes:
    return b"".join([chunk async for chunk in response.body_iterator])


@pytest.mark.asyncio
@pytest.mark.parametrize("url", [
    "http://127.0.0.1/a.jpg",
    "http://localhost/a.jpg",
    "http://0.0.0.0/a.jpg",
    "http://10.1.2.3/a.jpg",
    "http://172.16.0.1/a.jpg",
    "http://172.31.255.255/a.jpg",
    "http://192.168.1.1/a.jpg",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/a.jpg",
    "http://[::ffff:127.0.0.1]/a.jpg",
    "http://[fd00::1]/a.jpg",
    "http://2130706433/a.jpg",
    "http://0x7f000001/a.jpg",
    "http://0177.0.0.1/a.jpg",
    "http://rebind.example/a.jpg",
    "http://metadata.example/a.jpg",
    "http://dualstack.example/a.jpg",
    "http://unresolvable.example/a.jpg",
    "file:///etc/passwd",
    "gopher://cdn.example/a.jpg",
    "http://user:pass@cdn.example/a.jpg",
])
async def test_blocks_non_public_destinations_without_fetching(network, url) -> None:
    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(url)

    assert raised.value.status_code == 403
    assert network.requested == []


@pytest.mark.asyncio
@pytest.mark.parametrize("target", ["http://169.254.169.254/latest/meta-data/", "http://rebind.example/x", "http://[::1]/x"])
async def test_redirect_to_private_address_is_blocked_on_probe(network, target) -> None:
    network.routes[IMAGE_URL] = _redirect(target)

    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(IMAGE_URL)

    assert raised.value.status_code == 403
    assert all(urlsplit(url).hostname == "cdn.example" for url in network.requested)


@pytest.mark.asyncio
@pytest.mark.parametrize("w", [None, 400])
async def test_redirect_to_private_address_is_blocked_on_get(network, monkeypatch, w) -> None:
    # The HEAD probe may see something different from the GET; the GET must re-check every hop itself.
    async def probe(_url):
        return ImageProbe(proxy="", content_type="image/jpeg")

    monkeypatch.setattr(proxy, "probe_image", probe)
    network.routes[IMAGE_URL] = _redirect("https://cdn.example/b.jpg")
    network.routes["https://cdn.example/b.jpg"] = _redirect("http://169.254.169.254/latest/meta-data/")

    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(IMAGE_URL, w=w)

    assert raised.value.status_code == 403
    assert network.requested == [IMAGE_URL, "https://cdn.example/b.jpg"]


@pytest.mark.asyncio
async def test_public_redirect_is_followed(network) -> None:
    network.routes[IMAGE_URL] = _redirect("/b.jpg")
    network.routes["https://cdn.example/b.jpg"] = _jpeg(b"moved")

    response = await proxy.proxy_image(IMAGE_URL)

    assert await _body(response) == b"moved"


@pytest.mark.asyncio
async def test_redirect_loop_is_capped(network, monkeypatch) -> None:
    async def probe(_url):
        return ImageProbe(proxy="", content_type="image/jpeg")

    monkeypatch.setattr(proxy, "probe_image", probe)
    network.routes[IMAGE_URL] = _redirect(IMAGE_URL)

    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(IMAGE_URL)

    assert raised.value.status_code == 502
    assert len(network.requested) == proxy.MAX_REDIRECTS + 1


@pytest.mark.asyncio
async def test_public_image_streams_with_safe_headers(network) -> None:
    network.routes[IMAGE_URL] = _jpeg(b"\xff\xd8photo")

    response = await proxy.proxy_image(IMAGE_URL)

    assert await _body(response) == b"\xff\xd8photo"
    assert response.media_type == "image/jpeg"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in response.headers["content-security-policy"]


@pytest.mark.asyncio
async def test_stream_rejects_declared_oversize(network, monkeypatch) -> None:
    monkeypatch.setattr(proxy, "MAX_STREAM_BYTES", 10)
    network.routes[IMAGE_URL] = _jpeg(b"x" * 11)

    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(IMAGE_URL)

    assert raised.value.status_code == 413


@pytest.mark.asyncio
async def test_stream_aborts_undeclared_oversize_mid_body(network, monkeypatch) -> None:
    monkeypatch.setattr(proxy, "MAX_STREAM_BYTES", 10)

    async def chunks():
        for _ in range(5):
            yield b"xxxx"

    network.routes[IMAGE_URL] = httpx.Response(200, headers={"content-type": "image/jpeg"}, content=chunks())

    response = await proxy.proxy_image(IMAGE_URL)
    with pytest.raises(HTTPException) as raised:
        await _body(response)

    assert raised.value.status_code == 413


@pytest.mark.asyncio
async def test_stream_rejects_non_image_get(network, monkeypatch) -> None:
    async def probe(_url):
        return ImageProbe(proxy="", content_type="image/jpeg")

    monkeypatch.setattr(proxy, "probe_image", probe)
    network.routes[IMAGE_URL] = httpx.Response(200, content=b"<html>", headers={"content-type": "text/html"})

    with pytest.raises(HTTPException) as raised:
        await proxy.proxy_image(IMAGE_URL)

    assert raised.value.status_code == 400


# --- access control ---


@pytest.fixture
def client(network):
    network.routes[IMAGE_URL] = _jpeg(b"\xff\xd8photo")
    app = FastAPI()
    app.include_router(proxy.router, prefix="/api")
    app.dependency_overrides[proxy._optional_user] = lambda: None
    with TestClient(app) as test_client:
        yield SimpleNamespace(http=test_client, app=app, network=network)


def test_anonymous_request_is_rejected_before_fetching(client) -> None:
    response = client.http.get("/api/proxy/image", params={"url": IMAGE_URL})

    assert response.status_code == 401
    assert client.network.requested == []


def test_signed_in_user_can_proxy(client) -> None:
    client.app.dependency_overrides[proxy._optional_user] = lambda: SimpleNamespace(id="user")

    response = client.http.get("/api/proxy/image", params={"url": IMAGE_URL})

    assert response.status_code == 200
    assert response.content == b"\xff\xd8photo"


def test_signed_url_works_without_session(client) -> None:
    path = proxy.signed_proxy_path(IMAGE_URL, datetime.utcnow() + timedelta(days=1))

    response = client.http.get(path)

    assert response.status_code == 200
    assert response.content == b"\xff\xd8photo"


def test_signed_url_cannot_be_reused_for_another_url(client) -> None:
    path = proxy.signed_proxy_path(IMAGE_URL, datetime.utcnow() + timedelta(days=1))
    other = path.replace("a.jpg", "b.jpg")

    assert client.http.get(other).status_code == 401
    assert client.network.requested == []


def test_expired_or_tampered_signature_is_rejected(client) -> None:
    expired = proxy.signed_proxy_path(IMAGE_URL, datetime.utcnow() - timedelta(seconds=1))
    valid = proxy.signed_proxy_path(IMAGE_URL, datetime.utcnow() + timedelta(days=1))
    tampered = valid[:-4] + ("0000" if not valid.endswith("0000") else "1111")

    assert client.http.get(expired).status_code == 401
    assert client.http.get(tampered).status_code == 401
    assert client.network.requested == []


def test_signed_url_still_blocks_private_destinations(client) -> None:
    path = proxy.signed_proxy_path("http://169.254.169.254/latest/meta-data/", datetime.utcnow() + timedelta(days=1))

    assert client.http.get(path).status_code == 403
    assert client.network.requested == []


def test_public_share_signs_external_thumbnails_only(monkeypatch) -> None:
    from api.routes.public_recipes import common as public_recipes

    monkeypatch.setattr(public_recipes.settings, "r2_public_url", "https://images.example")
    expires_at = datetime.utcnow() + timedelta(days=7)

    signed = public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at)

    assert signed is not None and signed.startswith("/api/proxy/image?") and "sig=" in signed
    assert public_recipes._thumbnail_proxy_url("https://images.example/thumbnails/a.jpg", expires_at) is None
    assert public_recipes._thumbnail_proxy_url(None, expires_at) is None


WINDOW = 60 * 60
# Mid-window clock (100s into a window) so the tests never straddle a window boundary.
T0 = 1_800_000_000 // WINDOW * WINDOW + 100


def _freeze_time(monkeypatch, now: list[float]) -> None:
    """Patch the module-level `time` in the public-recipe signer and the proxy verifier with a controllable clock."""
    from api.routes.public_recipes import common as public_recipes

    fake = SimpleNamespace(time=lambda: now[0], monotonic=lambda: now[0])
    monkeypatch.setattr(public_recipes, "time", fake)
    monkeypatch.setattr(proxy, "time", fake)


def _exp(signed: str) -> int:
    return int(parse_qs(urlsplit(signed).query)["exp"][0])


def _shared_expiry(now: float, seconds: int) -> datetime:
    return datetime.fromtimestamp(now + seconds, tz=timezone.utc).replace(tzinfo=None)  # naive UTC, as in the DB


def test_public_thumbnail_signature_is_short_lived(monkeypatch) -> None:
    from api.routes.public_recipes import common as public_recipes

    _freeze_time(monkeypatch, [T0])

    exp = _exp(public_recipes._thumbnail_proxy_url(IMAGE_URL, _shared_expiry(T0, 7 * 86400)))

    assert 3600 <= exp - T0 <= 7200


def test_public_thumbnail_signature_never_outlives_the_share(monkeypatch) -> None:
    from api.routes.public_recipes import common as public_recipes

    _freeze_time(monkeypatch, [T0])
    expires_at = _shared_expiry(T0, 600)

    naive = _exp(public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at))
    aware = _exp(public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at.replace(tzinfo=timezone.utc)))

    assert naive == aware == T0 + 600


def test_public_thumbnail_url_is_stable_within_a_window(monkeypatch) -> None:
    from api.routes.public_recipes import common as public_recipes

    now = [T0]
    _freeze_time(monkeypatch, now)
    expires_at = _shared_expiry(T0, 7 * 86400)

    first = public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at)
    now[0] = T0 + 1000
    same_window = public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at)
    now[0] = T0 + WINDOW
    next_window = public_recipes._thumbnail_proxy_url(IMAGE_URL, expires_at)

    assert first == same_window
    assert next_window != first


def test_public_thumbnail_link_works_now_and_dies_after_two_hours(client, monkeypatch) -> None:
    from api.routes.public_recipes import common as public_recipes

    now = [T0]
    _freeze_time(monkeypatch, now)
    signed = public_recipes._thumbnail_proxy_url(IMAGE_URL, _shared_expiry(T0, 7 * 86400))

    assert client.http.get(signed).status_code == 200

    client.network.requested.clear()
    now[0] = T0 + 2 * WINDOW + 1
    assert client.http.get(signed).status_code == 401
    assert client.network.requested == []


# --- image_fetch.fetch_image (import thumbnail archiving) ---


@pytest.mark.asyncio
@pytest.mark.parametrize("url", ["http://169.254.169.254/latest/meta-data/", "http://rebind.example/a.jpg", "http://[::1]/a.jpg"])
async def test_fetch_image_blocks_private_destinations(network, url) -> None:
    with pytest.raises(image_fetch.UnsafeImageUrl):
        await image_fetch.fetch_image(url)

    assert network.requested == []


@pytest.mark.asyncio
async def test_fetch_image_blocks_redirect_to_private_address(network) -> None:
    network.routes[IMAGE_URL] = _redirect("https://cdn.example/b.jpg")
    network.routes["https://cdn.example/b.jpg"] = _redirect("http://169.254.169.254/latest/meta-data/")

    with pytest.raises(image_fetch.UnsafeImageUrl):
        await image_fetch.fetch_image(IMAGE_URL)

    assert network.requested == [IMAGE_URL, "https://cdn.example/b.jpg"]


@pytest.mark.asyncio
async def test_fetch_image_caps_redirect_hops(network) -> None:
    network.routes[IMAGE_URL] = _redirect(IMAGE_URL)

    with pytest.raises(image_fetch.ImageFetchError, match="too many redirects"):
        await image_fetch.fetch_image(IMAGE_URL)

    assert len(network.requested) == image_fetch.MAX_REDIRECTS + 1


@pytest.mark.asyncio
async def test_fetch_image_rejects_declared_oversize(network, monkeypatch) -> None:
    monkeypatch.setattr(image_fetch, "MAX_IMAGE_BYTES", 10)
    network.routes[IMAGE_URL] = _jpeg(b"x" * 11)

    with pytest.raises(image_fetch.ImageFetchError, match="size limit"):
        await image_fetch.fetch_image(IMAGE_URL)


@pytest.mark.asyncio
async def test_fetch_image_aborts_undeclared_oversize(network, monkeypatch) -> None:
    monkeypatch.setattr(image_fetch, "MAX_IMAGE_BYTES", 10)

    async def chunks():
        for _ in range(5):
            yield b"xxxx"

    network.routes[IMAGE_URL] = httpx.Response(200, headers={"content-type": "image/jpeg"}, content=chunks())

    with pytest.raises(image_fetch.ImageFetchError, match="size limit"):
        await image_fetch.fetch_image(IMAGE_URL)


@pytest.mark.asyncio
async def test_fetch_image_follows_public_redirect_and_decodes_gzip(network) -> None:
    import gzip

    network.routes[IMAGE_URL] = _redirect("/b.jpg")
    network.routes["https://cdn.example/b.jpg"] = httpx.Response(
        200, content=gzip.compress(b"\xff\xd8photo"), headers={"content-type": "image/jpeg", "content-encoding": "gzip"},
    )

    response = await image_fetch.fetch_image(IMAGE_URL)

    assert response.content == b"\xff\xd8photo"
    assert response.status_code == 200
