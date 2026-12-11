import re
import unicodedata

_WHITESPACE = re.compile(r"\s+")


def normalize_quick_meal(text: str) -> str:
    """casefold(NFKC(text)), whitespace collapsed, trailing punctuation stripped."""
    normalized = _WHITESPACE.sub(" ", unicodedata.normalize("NFKC", text).casefold()).strip()
    while normalized and unicodedata.category(normalized[-1]).startswith(("P", "Z")):
        normalized = normalized[:-1]
    return normalized


TAKEAWAY_PATTERNS: dict[str, tuple[str, ...]] = {
    "en": ("takeaway", "takeout", "take-out", "take out", "delivery", "eating out", "eat out", "restaurant", "order in"),
    "pl": ("na wynos", "dowóz", "na mieście", "restauracja"),
    "de": ("lieferdienst", "essen gehen", "bestellen", "imbiss"),
    "fr": ("à emporter", "livraison", "resto", "restaurant"),
    "es": ("para llevar", "a domicilio", "comer fuera"),
    "it": ("asporto", "domicilio", "cena fuori"),
    "pt": ("take away", "entrega", "comer fora"),
}

LEFTOVER_PATTERNS: tuple[str, ...] = (
    "leftovers",
    "leftover",
    "resztki",
    "reste",
    "restes",
    "sobras",
    "avanzi",
    "sobrantes",
)


def _compile(phrases: tuple[str, ...]) -> re.Pattern[str]:
    alternatives = "|".join(
        r"\s+".join(re.escape(word) for word in normalize_quick_meal(phrase).split(" ")) for phrase in phrases
    )
    return re.compile(rf"(?<!\w)(?:{alternatives})(?!\w)")


_TAKEAWAY_REGEX = _compile(tuple(phrase for phrases in TAKEAWAY_PATTERNS.values() for phrase in phrases))
_LEFTOVER_REGEX = _compile(LEFTOVER_PATTERNS)


def is_takeaway(text: str) -> bool:
    return _TAKEAWAY_REGEX.search(normalize_quick_meal(text)) is not None


def is_leftover(text: str) -> bool:
    return _LEFTOVER_REGEX.search(normalize_quick_meal(text)) is not None
