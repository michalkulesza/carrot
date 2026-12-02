import json
from pathlib import Path

import pytest

from api.services.video_identity import (
    VideoIdentity, response_video_identity, tiktok_video_id_from_response, video_identity,
)


@pytest.mark.parametrize("url", [
    "https://www.instagram.com/reel/AbC_d-1/",
    "https://instagram.com/reel/AbC_d-1?igsh=xyz#frag",
    "https://m.instagram.com/reels/AbC_d-1/",
])
def test_instagram_reel_variants(url):
    assert video_identity(url) == VideoIdentity("instagram", "AbC_d-1")


@pytest.mark.parametrize("kind", ["p", "tv"])
def test_instagram_post_and_tv(kind):
    assert video_identity(f"https://www.instagram.com/{kind}/Xy9/?utm=1") == VideoIdentity("instagram", "Xy9")


def test_tiktok_full_url():
    url = "https://www.tiktok.com/@chef/video/7312508978880154888?lang=en"
    assert video_identity(url) == VideoIdentity("tiktok", "7312508978880154888")


@pytest.mark.parametrize("url", [
    "https://vm.tiktok.com/ZMabc123/",
    "https://www.tiktok.com/t/ZTabc123/",
    "https://example.com/reel/abc",
    "https://www.instagram.com/someuser/",
    "https://notinstagram.com/reel/abc",
    "not a url",
])
def test_unidentifiable_urls_return_none(url):
    assert video_identity(url) is None


def test_short_link_uses_v1_flat_payload_id():
    assert response_video_identity("https://vm.tiktok.com/ZM1/", {"aweme_id": "123"}) == VideoIdentity("tiktok", "123")
    assert response_video_identity("https://vm.tiktok.com/ZM1/", {"id": "456"}) == VideoIdentity("tiktok", "456")


def test_short_link_uses_v2_payload_id():
    path = Path(__file__).parent / "captured-payloads/tiktok-v2-music-only.json"
    response = json.loads(path.read_text(encoding="utf-8"))
    expected = response["aweme_detail"]["aweme_id"]

    assert tiktok_video_id_from_response(response) == expected
    assert response_video_identity("https://vm.tiktok.com/ZM1/", response) == VideoIdentity("tiktok", expected)


def test_short_link_without_id_has_no_identity():
    assert response_video_identity("https://vm.tiktok.com/ZM1/", {"desc": "x"}) is None


def test_url_identity_wins_over_response():
    url = "https://www.tiktok.com/@a/video/111"
    assert response_video_identity(url, {"aweme_id": "222"}) == VideoIdentity("tiktok", "111")


def test_instagram_short_url_never_uses_response():
    assert response_video_identity("https://instagram.com/", {"id": "1"}) is None
