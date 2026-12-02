from __future__ import annotations

import json
from pathlib import Path

import pytest

from api.services.extraction_v2 import production
from api.services.extraction_v2.contracts import (
    CompleteOutcome, EvidenceReference, ExtractedRecipe, ExtractionStage, FailureReason,
)
from api.services.scraper import ReelMetadata, parse_scrapecreators_reel_response
from api.services.video_titles import MAX_CAPTION_TITLE_CHARS, caption_title, caption_title_override

CAPTURES = Path(__file__).parent / "captured-payloads"
TIKTOK_URL = "https://www.tiktok.com/@cook/video/7312508978880154888"
INSTAGRAM_URL = "https://www.instagram.com/reel/Da4Y2h4xCup/"


def _capture(name: str) -> dict:
    return json.loads((CAPTURES / name).read_text(encoding="utf-8"))


def _tiktok_fixture_caption() -> str:
    return parse_scrapecreators_reel_response(_capture("tiktok-v2-music-only.json"), TIKTOK_URL).description


def _instagram_capture_caption(name: str = "instagram-Da4Y2h4xCup.json") -> str:
    raw = _capture(name)["scrapecreators_response"]
    return parse_scrapecreators_reel_response(raw, INSTAGRAM_URL).description


def test_tiktok_v2_fixture_first_sentence_keeps_attached_emojis() -> None:
    assert caption_title(_tiktok_fixture_caption()) == "You guys need to try this creamy chicken cajun pasta🍝🤤"


def test_tiktok_v1_caption_first_sentence() -> None:
    caption = parse_scrapecreators_reel_response({"desc": "Garlic butter noodles. So quick! #food"}, TIKTOK_URL).description

    assert caption_title(caption) == "Garlic butter noodles"


def test_instagram_capture_first_sentence_strips_scrapecreators_wrapper() -> None:
    assert caption_title(_instagram_capture_caption()) == "Feta and tomato cottage cheese bread"


def test_instagram_tag_only_caption_has_no_first_sentence() -> None:
    assert caption_title('5 likes, 1 comment - cook on July 16, 2026: "@friend #bread #baking".') is None


def test_extracted_title_found_in_caption_is_kept() -> None:
    assert caption_title_override("Creamy Chicken Cajun Pasta", _tiktok_fixture_caption()) is None


def test_extracted_title_missing_from_caption_falls_back_to_first_sentence() -> None:
    assert caption_title_override("Cajun Chicken Alfredo", _tiktok_fixture_caption()) == (
        "You guys need to try this creamy chicken cajun pasta🍝🤤"
    )


def test_polish_hook_first_keeps_dish_name_found_later() -> None:
    caption = (
        '1,200 likes, 30 comments - cook on May 1, 2026: "Lepszych nie zjecie! 😍\n\n'
        'Kotlety mielone z serem – przepis poniżej.\nSkładniki: 500 g mięsa".'
    )

    assert caption_title_override("Kotlety mielone z serem", caption) is None


def test_title_only_in_transcript_falls_back_to_first_sentence() -> None:
    caption = "Lepszych nie zjecie! Zróbcie koniecznie #obiad"

    assert caption_title_override("Kotlety mielone", caption) == "Lepszych nie zjecie"


def test_title_matching_ignores_case_punctuation_and_emoji_but_needs_whole_words() -> None:
    caption = "BEST-EVER   pasta 🍝 alla vodka!"

    assert caption_title_override("Best ever pasta alla vodka", caption) is None
    assert caption_title_override("Pasta alla vodk", caption) == "BEST-EVER pasta 🍝 alla vodka"


def test_hashtag_only_caption_keeps_extracted_title() -> None:
    assert caption_title_override("Extractor title", "@riz #viral #pastarecipe") is None


@pytest.mark.parametrize(("caption", "title"), [
    ("Easy carbonara. Serves 2 people.", "Easy carbonara"),
    ("Best ramen ever!🍜 Next week: gyoza", "Best ramen ever🍜"),
    ("Lemon chicken\nIngredients: 1 lemon", "Lemon chicken"),
    ("Lemon chicken 🍋 so good. Try it", "Lemon chicken 🍋 so good"),
    ("Pasta for 1.5 people is fine. Really", "Pasta for 1.5 people is fine"),
    ("🥚 Eggs with character – spring brunch\n\nIngredients", "Eggs with character – spring brunch"),
    ("#ad @brand\nCrispy tofu bowl. Recipe below", "Crispy tofu bowl"),
    ("@riz #viral #pastarecipe", None),
    ("...", None),
    ("", None),
    (None, None),
])
def test_caption_title(caption, title) -> None:
    assert caption_title(caption) == title


def test_long_caption_is_capped_on_a_word_boundary() -> None:
    caption = "The creamiest one pan garlic parmesan chicken pasta with sun dried tomatoes and spinach for busy weeknights"

    title = caption_title(caption)

    assert title == "The creamiest one pan garlic parmesan chicken pasta with sun dried tomatoes and"
    assert len(title) <= MAX_CAPTION_TITLE_CHARS
    assert caption.startswith(title)


def _outcome(title: str | None, *, reference_ids: tuple[str, ...] = ()) -> CompleteOutcome:
    references = [
        EvidenceReference(evidence_id=evidence_id, locator_kind="html", locator="h1:0:5", quote=title or "x")
        for evidence_id in reference_ids
    ]
    recipe = ExtractedRecipe(title=title, title_references=references)
    return CompleteOutcome(outcome="complete", source_url=TIKTOK_URL, evidence=[], trace=[], recipe=recipe)


def _metadata(description: str, title: str | None = None) -> ReelMetadata:
    return ReelMetadata(
        source_url=TIKTOK_URL, canonical_url=TIKTOK_URL, description=description, thumbnail_url=None,
        creator_handle=None, video_url=None, title=title,
    )


def test_social_title_replaces_ungrounded_extracted_title() -> None:
    outcome = production._with_social_title(
        _outcome("Extractor title"), _metadata("Creamy cajun pasta🍝 So good"), is_youtube=False,
    )

    assert outcome.recipe.title == "Creamy cajun pasta🍝"
    assert outcome.recipe.title_references == []


def test_social_title_keeps_grounded_extracted_title() -> None:
    original = _outcome("Creamy Cajun Pasta")

    outcome = production._with_social_title(original, _metadata("Try my creamy cajun pasta!"), is_youtube=False)

    assert outcome is original


def test_linked_page_title_is_kept_even_when_absent_from_caption() -> None:
    original = _outcome("Kotlety mielone z serem", reference_ids=("linked_page:1",))

    outcome = production._with_social_title(original, _metadata("Lepszych nie zjecie! Link w bio"), is_youtube=False)

    assert outcome is original


@pytest.mark.parametrize("reference_ids", [("caption:0",), ("transcript:0",), ()])
def test_non_linked_page_title_absent_from_caption_uses_first_sentence(reference_ids) -> None:
    original = _outcome("Kotlety mielone z serem", reference_ids=reference_ids)

    outcome = production._with_social_title(original, _metadata("Lepszych nie zjecie! Link w bio"), is_youtube=False)

    assert outcome.recipe.title == "Lepszych nie zjecie"
    assert outcome.recipe.title_references == []


def test_youtube_uses_video_title_even_when_extracted_title_is_grounded() -> None:
    outcome = production._with_social_title(
        _outcome("Creamy Cajun Pasta"), _metadata("creamy cajun pasta", title="Easy Cajun Pasta"), is_youtube=True,
    )

    assert outcome.recipe.title == "Easy Cajun Pasta"


def test_failed_outcome_is_untouched() -> None:
    failed = production._failure(TIKTOK_URL, FailureReason.SOURCE_FETCH_FAILED, ExtractionStage.INPUT)

    assert production._with_social_title(failed, _metadata("Caption"), is_youtube=False) is failed
