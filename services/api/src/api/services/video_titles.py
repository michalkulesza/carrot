from __future__ import annotations

import re
import unicodedata

_HASHTAG_RE = re.compile(r"#\w+")
_MENTION_RE = re.compile(r"(?<!\w)@[\w.]+")
_EMOJI_RANGES = ((0x1F000, 0x1FAFF), (0x203C, 0x203C), (0x2049, 0x2049), (0x2190, 0x21FF), (0x2300, 0x23FF), (0x2600, 0x27BF), (0x2B00, 0x2BFF))
_EMOJI_JOINERS = (0xFE0F, 0x200D)
_EMOJI = "[" + "".join(f"{chr(low)}-{chr(high)}" for low, high in _EMOJI_RANGES) + "".join(map(chr, _EMOJI_JOINERS)) + "]"
_SENTENCE_END_RE = re.compile(rf"[.!?…]+(?P<emoji>{_EMOJI}*)(?=\s|$)|\n|(?P<gap>(?<={_EMOJI})(?=\s+\S))")
# ScrapeCreators wraps Instagram captions as '13K likes, 99 comments - handle on May 1, 2026: "<caption>".'
_INSTAGRAM_WRAPPER_RE = re.compile(
    r'^(?:[\d.,]+[KMB]? likes?, [\d.,]+[KMB]? comments? - )?[\w.]+ on [A-Z][a-z]+ \d{1,2}, \d{4}: "(?P<caption>.*?)"\.?\s*$',
    re.S,
)
_TRAILING_TERMINATORS = ".!?…:;,-–— "
MAX_CAPTION_TITLE_CHARS = 80


def clean_youtube_title(title: str | None) -> str | None:
    if not title:
        return None
    return " ".join(_HASHTAG_RE.sub(" ", title).split()) or None


def _first_sentence(text: str) -> str:
    start = 0
    for match in _SENTENCE_END_RE.finditer(text):
        # Emoji-then-space only ends a sentence before a capital letter ("pasta🍝🤤 This pasta...").
        if match.group("gap") is not None and not text[match.end():].lstrip()[:1].isupper():
            continue
        sentence = (text[start:match.start()] + (match.group("emoji") or "")).strip()
        if _has_words(sentence):
            return sentence
        start = match.end()
    return text[start:].strip()


def _has_words(text: str) -> bool:
    return any(character.isalnum() for character in text)


def _cap_at_word(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit + 1].rsplit(" ", 1)[0]
    return cut if cut and len(cut) <= limit else text[:limit]


def caption_body(caption: str) -> str:
    wrapped = _INSTAGRAM_WRAPPER_RE.match(caption)
    return wrapped.group("caption") if wrapped else caption


def caption_title(caption: str | None) -> str | None:
    if not caption:
        return None

    untagged = _MENTION_RE.sub(" ", _HASHTAG_RE.sub(" ", caption_body(caption)))
    sentence = " ".join(_first_sentence(untagged).split()).rstrip(_TRAILING_TERMINATORS)

    return _cap_at_word(sentence, MAX_CAPTION_TITLE_CHARS).rstrip(_TRAILING_TERMINATORS) or None


def _match_form(text: str) -> str:
    words = "".join(character if character.isalnum() else " " for character in unicodedata.normalize("NFC", text.casefold()))
    return f" {' '.join(words.split())} "


def caption_title_override(extracted_title: str | None, caption: str | None) -> str | None:
    if not caption:
        return None

    body = caption_body(caption)
    normalized_title = _match_form(extracted_title or "")
    if normalized_title.strip() and normalized_title in _match_form(body):
        return None

    return caption_title(body)
