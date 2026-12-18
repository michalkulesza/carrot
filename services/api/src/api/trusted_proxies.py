"""Which peers may set X-Forwarded-For. Only the reverse proxy (Caddy) is trusted, not every private address,
so sibling containers on the Docker network can't spoof their IP to dodge per-IP rate limits."""

import ipaddress
import logging
from pathlib import Path

from api.config import settings

logger = logging.getLogger(__name__)

IPNetwork = ipaddress.IPv4Network | ipaddress.IPv6Network


def parse_default_gateway(route_table: str) -> str | None:
    """IPv4 default gateway from /proc/net/route text (little-endian hex), or None."""
    for line in route_table.splitlines():
        fields = line.split()
        if len(fields) < 8 or fields[1] != "00000000" or fields[7] != "00000000":
            continue
        try:
            gateway = int(fields[2], 16)
        except ValueError:
            continue
        if gateway:
            return str(ipaddress.IPv4Address(int.from_bytes(gateway.to_bytes(4, "big"), "little")))
    return None


def read_default_gateway() -> str | None:
    try:
        return parse_default_gateway(Path("/proc/net/route").read_text())
    except OSError:
        return None


def build_trusted_proxies(setting: str, gateway: str | None) -> tuple[IPNetwork, ...]:
    if setting.strip():
        return tuple(ipaddress.ip_network(entry.strip(), strict=False) for entry in setting.split(",") if entry.strip())
    networks = [ipaddress.ip_network("127.0.0.0/8"), ipaddress.ip_network("::1/128")]
    if gateway:
        networks.append(ipaddress.ip_network(f"{gateway}/32"))
    return tuple(networks)


def _load() -> tuple[IPNetwork, ...]:
    gateway = read_default_gateway()
    if not settings.trusted_proxies.strip() and gateway is None and Path("/.dockerenv").exists():
        logger.warning("No default gateway found; X-Forwarded-For is not trusted, so all clients share one rate-limit bucket")
    return build_trusted_proxies(settings.trusted_proxies, gateway)


TRUSTED_PROXIES = _load()


def is_trusted_proxy(host: str | None) -> bool:
    try:
        address = ipaddress.ip_address(host or "")
    except ValueError:
        return False
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        address = address.ipv4_mapped
    return any(address.version == network.version and address in network for network in TRUSTED_PROXIES)
