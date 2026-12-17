"""Outbound HTTP for user-supplied URLs with DNS pinning.

The hostname is resolved exactly once per connection, every resolved address is validated, and the socket is
opened to that validated IP. TLS SNI/certificate checks and the Host header still use the original hostname, so
a DNS-rebinding answer cannot swap in a private address between validation and connect.
"""

import asyncio
import ipaddress
import socket
from collections.abc import Iterable

import httpcore
import httpx
from httpcore._backends.anyio import AnyIOBackend


class UnsafeDestinationError(httpx.ConnectError):
    """Raised when a hostname resolves to (or is) a non-public address."""


def is_public_address(address: str) -> bool:
    try:
        parsed = ipaddress.ip_address(address.split("%", 1)[0])
    except ValueError:
        return False
    if isinstance(parsed, ipaddress.IPv6Address) and parsed.ipv4_mapped is not None:
        parsed = parsed.ipv4_mapped
    if isinstance(parsed, ipaddress.IPv6Address) and parsed.sixtofour is not None:
        if not is_public_address(str(parsed.sixtofour)):
            return False
    return (
        parsed.is_global and not parsed.is_private and not parsed.is_loopback and not parsed.is_link_local
        and not parsed.is_multicast and not parsed.is_reserved and not parsed.is_unspecified
    )


async def resolve_addresses(host: str, port: int) -> list[str]:
    try:
        entries = await asyncio.to_thread(socket.getaddrinfo, host, port, type=socket.SOCK_STREAM)
    except OSError as error:
        raise UnsafeDestinationError(f"cannot resolve {host}") from error
    return list(dict.fromkeys(str(entry[4][0]) for entry in entries))


class PinnedNetworkBackend(AnyIOBackend):
    """Resolve + validate in connect_tcp, then connect to the validated IP (SNI keeps using the hostname)."""

    async def connect_tcp(
        self, host: str, port: int, timeout: float | None = None, local_address: str | None = None,
        socket_options: Iterable[tuple[int, int, int] | tuple[int, int, bytes]] | None = None,
    ) -> httpcore.AsyncNetworkStream:
        addresses = await resolve_addresses(host.strip("[]"), port)
        if not addresses or not all(is_public_address(address) for address in addresses):
            raise UnsafeDestinationError(f"{host} does not resolve to a public destination")
        last_error: Exception | None = None
        for address in addresses:
            try:
                return await super().connect_tcp(address, port, timeout, local_address, socket_options)
            except (httpcore.ConnectError, httpcore.ConnectTimeout) as error:
                last_error = error
        assert last_error is not None
        raise last_error


def _pin(transport: object) -> None:
    pool = getattr(transport, "_pool", None)
    if isinstance(transport, httpx.AsyncHTTPTransport) and isinstance(pool, httpcore.AsyncConnectionPool):
        pool._network_backend = PinnedNetworkBackend()  # noqa: SLF001 - httpx exposes no public hook


class ProxyValidatingTransport(httpx.AsyncBaseTransport):
    """Wraps a proxied transport. The upstream proxy would otherwise resolve the hostname itself (and could be
    rebound to an internal address on its own network), so the hostname is resolved and validated here and the
    request is sent to the validated IP literal. The Host header keeps the original host, and ``sni_hostname``
    makes httpcore use the hostname for TLS SNI and certificate verification."""

    def __init__(self, inner: httpx.AsyncBaseTransport) -> None:
        self._inner = inner

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        host = request.url.host
        if _is_ip_literal(host):
            if not is_public_address(host):
                raise UnsafeDestinationError(f"{host} is not a public destination")
            return await self._inner.handle_async_request(request)
        port = request.url.port or (443 if request.url.scheme == "https" else 80)
        addresses = await resolve_addresses(host, port)
        if not addresses or not all(is_public_address(address) for address in addresses):
            raise UnsafeDestinationError(f"{host} does not resolve to a public destination")
        pinned = httpx.Request(
            request.method,
            request.url.copy_with(host=_preferred_address(addresses)),
            headers=request.headers,  # already carries Host: <original host[:port]>
            stream=request.stream,
            extensions={**request.extensions, "sni_hostname": host},
        )
        return await self._inner.handle_async_request(pinned)

    async def aclose(self) -> None:
        await self._inner.aclose()


def _preferred_address(addresses: list[str]) -> str:
    """First IPv4 address if any: the egress SOCKS proxies run without IPv6 routing, so IPv6 targets may be
    unreachable. Every address has already been validated by the caller."""
    for address in addresses:
        if ipaddress.ip_address(address.split("%", 1)[0]).version == 4:
            return address
    return addresses[0]


def _is_ip_literal(host: str) -> bool:
    try:
        ipaddress.ip_address(host.split("%", 1)[0])
    except ValueError:
        return False
    return True


def safe_async_client(proxy: str | None = None, **kwargs: object) -> httpx.AsyncClient:
    """AsyncClient for user-supplied URLs. Without an upstream proxy the connection is DNS-pinned; with one, every
    request is resolved and validated locally and sent to the validated IP (see ProxyValidatingTransport)."""
    client = httpx.AsyncClient(proxy=proxy or None, **kwargs)  # type: ignore[arg-type]
    _pin(getattr(client, "_transport", None))
    if proxy:
        mounts = getattr(client, "_mounts", {})  # httpx exposes no public hook
        for pattern, transport in mounts.items():
            if transport is not None:
                mounts[pattern] = ProxyValidatingTransport(transport)
    return client
