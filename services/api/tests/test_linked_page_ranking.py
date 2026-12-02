from __future__ import annotations

import pytest

from api.services.extraction_v2.sources import is_non_recipe_host, rank_candidate_links, unique_safe_links

BASE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"


@pytest.mark.parametrize("url", [
    "https://www.youtube.com/@channel", "https://youtu.be/abc", "https://music.youtube.com/x",
    "https://www.instagram.com/cook/", "https://vm.tiktok.com/x", "https://m.facebook.com/page",
    "https://x.com/cook", "https://twitter.com/cook", "https://www.threads.net/@cook",
    "https://www.amazon.com/dp/B0", "https://smile.amazon.co.uk/dp/B0", "https://amzn.to/3abc", "https://a.co/d/xyz",
    "https://www.patreon.com/cook", "https://open.spotify.com/show/1", "https://discord.gg/abc",
    "https://podcasts.apple.com/us/podcast/x", "https://linktr.ee/cook",
])
def test_non_recipe_hosts(url) -> None:
    assert is_non_recipe_host(url)


@pytest.mark.parametrize("url", [
    "https://example.com/recipe/x", "https://notyoutube.com/recipe", "https://amazonian-recipes.com/x",
    "https://www.apple.com/newsroom", "https://example.co/pasta",
])
def test_recipe_capable_hosts(url) -> None:
    assert not is_non_recipe_host(url)


def test_youtube_description_puts_labelled_recipe_link_first_and_skips_non_recipe_hosts() -> None:
    text = (
        "Creamy pasta\n\n"
        "Today's video is sponsored by NordVPN: https://nordvpn.com/cook\n"
        "My knives: https://amzn.to/3abc\n"
        "Follow me https://www.instagram.com/cook/\n"
        "Full recipe: https://example.com/blog/creamy-pasta\n"
    )
    urls = ["https://nordvpn.com/cook", "https://amzn.to/3abc", "https://www.instagram.com/cook/", "https://example.com/blog/creamy-pasta"]

    links, skipped = unique_safe_links(urls, BASE, 3, text)

    assert links == ["https://example.com/blog/creamy-pasta", "https://nordvpn.com/cook"]
    assert skipped == ["link:https://amzn.to/3abc:non_recipe_host", "link:https://www.instagram.com/cook/:non_recipe_host"]


def test_polish_label_on_previous_line_is_recognised() -> None:
    text = "Sklep: https://shop.example.com/noze\nPrzepis:\nhttps://blog.example.pl/kotlety\n"

    ranked = rank_candidate_links(["https://shop.example.com/noze", "https://blog.example.pl/kotlety"], text)

    assert ranked == ["https://blog.example.pl/kotlety", "https://shop.example.com/noze"]


def test_label_window_stops_at_previous_link() -> None:
    text = "Full recipe: https://blog.example.com/a\nMy knives https://shop.example.com/k"

    ranked = rank_candidate_links(["https://shop.example.com/k", "https://blog.example.com/a"], text)

    assert ranked == ["https://blog.example.com/a", "https://shop.example.com/k"]


def test_diacritic_insensitive_label() -> None:
    text = "Merch https://merch.example.com\nRÉCETTE complète : https://cuisine.example.fr/plat"

    ranked = rank_candidate_links(["https://merch.example.com", "https://cuisine.example.fr/plat"], text)

    assert ranked[0] == "https://cuisine.example.fr/plat"


def test_url_path_tier_ranks_after_label_and_before_rest() -> None:
    urls = ["https://a.example.com/about", "https://b.example.com/rezepte/kuchen", "https://c.example.com/x", "https://d.example.com/recipes/pie"]
    text = "Links https://a.example.com/about https://b.example.com/rezepte/kuchen\nRecipe here https://c.example.com/x"

    ranked = rank_candidate_links([*urls], text)

    assert ranked == [
        "https://c.example.com/x", "https://b.example.com/rezepte/kuchen", "https://d.example.com/recipes/pie",
        "https://a.example.com/about",
    ]


def test_description_links_absent_from_text_rank_by_url_only() -> None:
    ranked = rank_candidate_links(["https://shop.example.com/x", "https://site.example.com/recipe/y"], "no links here")

    assert ranked == ["https://site.example.com/recipe/y", "https://shop.example.com/x"]


def test_unranked_links_keep_original_order_and_limit_is_recorded() -> None:
    urls = [f"https://site{index}.example.com/page" for index in range(5)]

    links, skipped = unique_safe_links(urls, BASE, 3, "")

    assert links == urls[:3]
    assert skipped == [f"link:{url}:limit" for url in urls[3:]]
