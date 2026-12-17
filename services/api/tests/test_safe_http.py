import httpx
import pytest

from api.services import safe_http
from api.services.safe_http import PinnedNetworkBackend, UnsafeDestinationError, is_public_address


@pytest.mark.parametrize("address", [
    "127.0.0.1", "10.1.2.3", "169.254.169.254", "::1", "192.168.0.1", "100.64.0.1", "0.0.0.0",
    "224.0.0.1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "fe80::1", "fc00::1", "2002:7f00:1::",
])
def test_non_public_addresses_rejected(address: str) -> None:
    assert not is_public_address(address)


def test_public_addresses_allowed() -> None:
    assert is_public_address("93.184.216.34")
    assert is_public_address("2606:2800:220:1:248:1893:25c8:1946")


@pytest.fixture
def connected(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    hosts: list[str] = []

    async def fake_connect(self: object, host: str, port: int, *args: object, **kwargs: object) -> str:
        hosts.append(host)
        return "stream"

    monkeypatch.setattr(safe_http.AnyIOBackend, "connect_tcp", fake_connect)
    return hosts


def _resolve_to(monkeypatch: pytest.MonkeyPatch, *addresses: str) -> None:
    async def fake_resolve(host: str, port: int) -> list[str]:
        return list(addresses)

    monkeypatch.setattr(safe_http, "resolve_addresses", fake_resolve)


@pytest.mark.anyio
@pytest.mark.parametrize("address", ["127.0.0.1", "10.0.0.5", "169.254.169.254", "::1"])
async def test_connect_rejects_private_resolution(monkeypatch: pytest.MonkeyPatch, connected: list[str], address: str) -> None:
    _resolve_to(monkeypatch, address)
    with pytest.raises(UnsafeDestinationError):
        await PinnedNetworkBackend().connect_tcp("evil.example", 443)
    assert connected == []


@pytest.mark.anyio
async def test_connect_rejects_mixed_resolution(monkeypatch: pytest.MonkeyPatch, connected: list[str]) -> None:
    _resolve_to(monkeypatch, "93.184.216.34", "127.0.0.1")
    with pytest.raises(UnsafeDestinationError):
        await PinnedNetworkBackend().connect_tcp("evil.example", 443)
    assert connected == []


@pytest.mark.anyio
async def test_connect_pins_validated_public_ip(monkeypatch: pytest.MonkeyPatch, connected: list[str]) -> None:
    _resolve_to(monkeypatch, "93.184.216.34")
    assert await PinnedNetworkBackend().connect_tcp("example.com", 443) == "stream"
    assert connected == ["93.184.216.34"]


@pytest.mark.anyio
async def test_client_request_to_rebound_host_fails(monkeypatch: pytest.MonkeyPatch, connected: list[str]) -> None:
    _resolve_to(monkeypatch, "127.0.0.1")
    async with safe_http.safe_async_client() as client:
        with pytest.raises(httpx.ConnectError):
            await client.get("http://rebind.example/")
    assert connected == []


def test_proxy_client_wraps_proxy_transport_with_validation() -> None:
    client = safe_http.safe_async_client("http://proxy.invalid:8080")
    transports = [t for t in client._mounts.values() if t is not None]  # noqa: SLF001
    assert transports and all(isinstance(t, safe_http.ProxyValidatingTransport) for t in transports)


def _proxied_client(seen: list[httpx.Request]) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(302, headers={"location": "https://other.example/x"}) if request.url.path == "/r" else httpx.Response(200)

    client = safe_http.safe_async_client("socks5://proxy.invalid:1080", follow_redirects=False)
    wrappers = [t for t in client._mounts.values() if isinstance(t, safe_http.ProxyValidatingTransport)]
    assert len(wrappers) == 1
    wrappers[0]._inner = httpx.MockTransport(handler)
    return client


@pytest.mark.anyio
async def test_proxied_request_goes_to_validated_ip_with_host_and_sni(monkeypatch: pytest.MonkeyPatch) -> None:
    _resolve_to(monkeypatch, "93.184.216.34")
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        response = await client.get("https://example.com:8443/a?b=1")
    assert response.status_code == 200
    assert response.url == "https://example.com:8443/a?b=1"
    (request,) = seen
    assert request.url.host == "93.184.216.34" and request.url.port == 8443 and request.url.path == "/a"
    assert request.headers["host"] == "example.com:8443"
    assert request.extensions["sni_hostname"] == "example.com"


@pytest.mark.anyio
async def test_proxied_ipv6_destination_is_bracketed(monkeypatch: pytest.MonkeyPatch) -> None:
    _resolve_to(monkeypatch, "2606:2800:220:1:248:1893:25c8:1946")
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        await client.get("https://example.com/")
    assert str(seen[0].url).startswith("https://[2606:2800:220:1:248:1893:25c8:1946]/")
    assert seen[0].headers["host"] == "example.com"


@pytest.mark.anyio
async def test_proxied_request_prefers_ipv4_over_ipv6(monkeypatch: pytest.MonkeyPatch) -> None:
    _resolve_to(monkeypatch, "2606:2800:220:1:248:1893:25c8:1946", "93.184.216.34")
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        await client.get("https://example.com/")
    assert seen[0].url.host == "93.184.216.34"
    assert seen[0].headers["host"] == "example.com"
    assert seen[0].extensions["sni_hostname"] == "example.com"


@pytest.mark.anyio
@pytest.mark.parametrize("addresses", [("127.0.0.1",), ("192.168.1.10",), ("93.184.216.34", "10.0.0.5")])
async def test_proxied_rebinding_rejected_before_proxy(monkeypatch: pytest.MonkeyPatch, addresses: tuple[str, ...]) -> None:
    _resolve_to(monkeypatch, *addresses)
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        with pytest.raises(UnsafeDestinationError):
            await client.get("https://evil.example/")
    assert seen == []


@pytest.mark.anyio
async def test_proxied_private_ip_literal_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        with pytest.raises(UnsafeDestinationError):
            await client.get("http://169.254.169.254/latest")
    assert seen == []


@pytest.mark.anyio
async def test_proxied_redirect_hop_is_revalidated(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_resolve(host: str, port: int) -> list[str]:
        return ["10.0.0.9"] if host == "other.example" else ["93.184.216.34"]

    monkeypatch.setattr(safe_http, "resolve_addresses", fake_resolve)
    seen: list[httpx.Request] = []
    async with _proxied_client(seen) as client:
        first = await client.get("https://example.com/r")
        assert first.is_redirect
        with pytest.raises(UnsafeDestinationError):
            await client.get(first.headers["location"])
    assert len(seen) == 1
