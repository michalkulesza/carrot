import ipaddress

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from api import rate_limit, trusted_proxies
from api.rate_limit import Limit, client_ip, enforce_rate_limit

ROUTE_TABLE = """Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT
eth0\t00000000\t010016AC\t0003\t0\t0\t0\t00000000\t0\t0\t0
eth0\t000016AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0
"""
GATEWAY = "172.22.0.1"


def _request(peer: str, forwarded: str) -> Request:
    return Request({"type": "http", "headers": [(b"x-forwarded-for", forwarded.encode())], "client": (peer, 1)})


@pytest.fixture
def gateway_trusted(monkeypatch):
    monkeypatch.setattr(trusted_proxies, "TRUSTED_PROXIES", trusted_proxies.build_trusted_proxies("", GATEWAY))


def test_parse_default_gateway_from_real_sample():
    assert trusted_proxies.parse_default_gateway(ROUTE_TABLE) == GATEWAY


def test_parse_default_gateway_without_default_route():
    table = "Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\nlo\t0000007F\t00000000\t0001\t0\t0\t0\t000000FF\n"
    assert trusted_proxies.parse_default_gateway(table) is None


@pytest.mark.parametrize("text", ["", "garbage", "eth0 00000000 ZZZZ 0003 0 0 0 00000000", "a b c"])
def test_parse_default_gateway_garbage(text):
    assert trusted_proxies.parse_default_gateway(text) is None


def test_default_networks_with_and_without_gateway():
    networks = trusted_proxies.build_trusted_proxies("  ", GATEWAY)
    assert networks == tuple(ipaddress.ip_network(n) for n in ("127.0.0.0/8", "::1/128", f"{GATEWAY}/32"))
    assert trusted_proxies.build_trusted_proxies("", None) == networks[:2]


def test_explicit_setting_replaces_defaults():
    networks = trusted_proxies.build_trusted_proxies("10.0.0.5, 192.168.0.0/16,,", GATEWAY)
    assert networks == (ipaddress.ip_network("10.0.0.5/32"), ipaddress.ip_network("192.168.0.0/16"))


def test_invalid_entry_raises():
    with pytest.raises(ValueError):
        trusted_proxies.build_trusted_proxies("10.0.0.5,not-an-ip", GATEWAY)


def test_is_trusted_proxy_edge_cases(gateway_trusted):
    assert trusted_proxies.is_trusted_proxy("127.0.0.1")
    assert trusted_proxies.is_trusted_proxy("::1")
    assert trusted_proxies.is_trusted_proxy(f"::ffff:{GATEWAY}")
    assert not trusted_proxies.is_trusted_proxy("2001:db8::1")
    assert not trusted_proxies.is_trusted_proxy(None)
    assert not trusted_proxies.is_trusted_proxy("testclient")


def test_client_ip_trusts_gateway_peer(gateway_trusted):
    assert client_ip(_request(GATEWAY, "1.2.3.4, 203.0.113.7")) == "203.0.113.7"


def test_client_ip_ignores_forwarded_for_from_sibling_container(gateway_trusted):
    for spoofed in ("1.1.1.1", "2.2.2.2", "3.3.3.3"):
        assert client_ip(_request("172.22.0.3", spoofed)) == "172.22.0.3"


def test_client_ip_public_peer_is_itself(gateway_trusted):
    assert client_ip(_request("8.8.8.8", "203.0.113.7")) == "8.8.8.8"


def test_sibling_container_cannot_dodge_rate_limit_by_rotating_forwarded_for(gateway_trusted):
    rate_limit.limiter.reset()
    try:
        limits = (Limit(3, 60),)
        for i in range(3):
            enforce_rate_limit((f"t:ip:{client_ip(_request('172.22.0.3', f'9.9.9.{i}'))}", limits))
        with pytest.raises(HTTPException) as error:
            enforce_rate_limit((f"t:ip:{client_ip(_request('172.22.0.3', '9.9.9.99'))}", limits))
        assert error.value.status_code == 429
    finally:
        rate_limit.limiter.reset()
