"""Item-name normalization for shopping "buy again" suggestions.

`strip_quantity` is a port of `parseItemQuantity` in
apps/web/src/pages/ShoppingListPage/itemQuantity.ts. Keep the patterns in sync.
"""

import re
import unicodedata

MAX_NAME_LENGTH = 200

_FRACTION = r"(?:[0-9]+[/⁄][1-9][0-9]*|[¼½¾⅓⅔⅛⅜⅝⅞])"
_NUMBER = rf"(?:[0-9]+\s+{_FRACTION}|[0-9]+[¼½¾⅓⅔⅛⅜⅝⅞]|{_FRACTION}|[0-9]+(?:[.,][0-9]+)?)"
_QUANTITY_PATTERN = re.compile(
    rf"^({_NUMBER}(?:\s*[–—-]\s*{_NUMBER})?)(?=\s|[^\W\d_]|$)"
)

_UNIT_PATTERN = re.compile(
    r"^(?:cuillères?\s+à\s+(?:soupe|café)|cucharadas?\s+soperas?|cucharaditas?\s+de\s+(?:café|té)"
    r"|łyż(?:ka|ki|ek|kę)|łyżecz(?:ka|ki|ek|kę)|esslöffel|teelöffel|cucchiaio?|cucchiain[oi]"
    r"|colher(?:es)?\s+de\s+(?:sopa|chá|cha|café|cafe|sobremesa)|colher(?:es)?|xícaras?|xicaras?"
    r"|chávenas?|chavenas?|tazze?|łyż\.|łyżecz\.|c\.?\s*à\s*[sc]\.?|tbsp|tsp|cups?|cloves?|pieces?"
    r"|sprigs?|leaves|leaf|sheets?|slices?|cans?|bunch(?:es)?|pinch(?:es)?|handfuls?|cuillères?"
    r"|cucharadas?|cucharaditas?|tazas?|gousses?|feuilles?|grammes?|gramos?|grams?|kilogrammes?"
    r"|kilogramos?|kilograms?|millilitres?|milliliters?|mililitros?|litres?|liters?|litros?"
    r"|szklank(?:a|i|ę|ek)|ząb(?:ek|ki|ków)|szt\.?|el|tl|kg|ml|cl|lb|oz|g|l|x)(?=\s|$)",
    re.IGNORECASE,
)


def strip_quantity(text: str) -> str:
    trimmed = text.strip()
    quantity = _QUANTITY_PATTERN.match(trimmed)
    if not quantity:
        return trimmed

    after_quantity = trimmed[quantity.end():]
    remainder = after_quantity.lstrip()
    unit = _UNIT_PATTERN.match(remainder)
    name = remainder[unit.end():].lstrip() if unit else remainder
    # An attached word must be a recognized unit, and a quantity needs an ingredient name.
    if not name or (not after_quantity[:1].isspace() and not unit):
        return trimmed
    return name


def name_key(text: str) -> str:
    name = unicodedata.normalize("NFKC", strip_quantity(text)).casefold()
    return " ".join(name.split())[:MAX_NAME_LENGTH]


def display_name(text: str) -> str:
    name = strip_quantity(text)
    return (name[:1].upper() + name[1:])[:MAX_NAME_LENGTH]
