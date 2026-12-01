"""Author notes from recipe-card plugins with stable, dedicated notes containers."""

from __future__ import annotations

import re

from bs4 import BeautifulSoup, NavigableString, Tag

MAX_NOTES_CHARS = 5_000
_NOTES_SELECTORS = (
    ".wprm-recipe-notes",
    ".tasty-recipes-notes-body",
    ".tasty-recipes-notes",
    ".mv-create-notes",
    ".cooked-recipe-notes",
)
_EXCLUDED_SELECTOR = (
    ".wprm-recipe-ingredient-notes, .wprm-recipe-equipment-notes, "
    '[class*="wprm-private-notes"], .cwp-private-notes'
)
_HEADING_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
_BLOCK_TAGS = {"p", "div", "ul", "ol", "li", "blockquote", "section", *_HEADING_TAGS}
_HEADING_ONLY = re.compile(r"^(?:recipe\s+)?(?:notes?|tips?|recipe notes?)\s*:?$", re.IGNORECASE)


def extract_source_notes(html: str) -> str | None:
    soup = BeautifulSoup(html, "html.parser")
    for selector in _NOTES_SELECTORS:
        for container in soup.select(selector):
            if text := _notes_text(container):
                return text
    return None


def _notes_text(container: Tag) -> str | None:
    for excluded in container.select(_EXCLUDED_SELECTOR):
        excluded.decompose()
    first = next((child for child in container.children if isinstance(child, Tag)), None)
    if first is not None and first.name in _HEADING_TAGS:
        first.decompose()

    lines: list[str] = []
    current: list[str] = []
    bullet_pending = False

    def flush() -> None:
        nonlocal bullet_pending
        line = re.sub(r"[ \t\u00a0]+", " ", "".join(current)).strip()
        current.clear()
        if line:
            lines.append(f"- {line}" if bullet_pending else line)
            bullet_pending = False

    def walk(node: Tag) -> None:
        nonlocal bullet_pending
        for child in node.children:
            if isinstance(child, NavigableString):
                current.append(str(child).replace("\n", " "))
            elif child.name in {"script", "style"}:
                continue
            elif child.name == "br":
                flush()
            elif child.name == "li":
                flush()
                bullet_pending = True
                walk(child)
                flush()
                bullet_pending = False
            elif child.name in _BLOCK_TAGS:
                flush()
                walk(child)
                flush()
            else:
                walk(child)

    walk(container)
    flush()

    text = "\n".join(lines).strip()
    if not text or _HEADING_ONLY.match(text):
        return None
    return text[:MAX_NOTES_CHARS].rstrip()
