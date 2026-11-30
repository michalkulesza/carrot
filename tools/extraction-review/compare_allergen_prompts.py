"""Compare the legacy single-allergen prompt with the full 24-allergen prompt over the captured fixtures.

Requires GEMINI_API_KEY. Ingredient lines come from the reviewed extraction expectations, so no page is fetched.

    uv run --project services/api python tools/extraction-review/compare_allergen_prompts.py --limit 10
    uv run --project services/api python tools/extraction-review/compare_allergen_prompts.py --allergens gluten,milk
"""
from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path

from google.genai import types
from pydantic import BaseModel

from api.constants import ALLERGENS
from api.services import gemini

EXPECTATIONS = Path(__file__).parents[2] / "services/api/tests/fixtures/extraction_v2/expectations.json"
DEFAULT_ALLERGENS = ["gluten", "milk", "eggs", "peanuts", "tree nuts", "soybeans", "fish", "crustaceans", "sesame", "lactose"]

LEGACY_SYSTEM = """\
You are an allergen detection assistant. Given a numbered list of ingredients and
a list of allergens to check, identify which ingredients contain each allergen
and suggest a substitute.

Only report an allergen when the ingredient text itself provides reliable
evidence that the allergen is present. Do not infer an allergen from a product
that has brand- or recipe-dependent formulations. In particular, generic
sauces, condiments, seasoning mixes, stocks, broths, pastes, dressings, and
marinades are not proof of gluten or another allergen unless the ingredient text
explicitly names an allergen-bearing component. "Chili garlic sauce" alone is
not evidence of gluten; "chili garlic sauce containing wheat" is.

For each ingredient return (in the same order):
- allergen: the exact allergen name from the provided list if found, else null
- substitute: the full replacement ingredient text, or null if no allergen found.

Return exactly as many entries as there are input ingredients, in the same order.
"""


class _LegacyFlag(BaseModel):
    allergen: str | None = None
    substitute: str | None = None


class _LegacyResult(BaseModel):
    results: list[_LegacyFlag]


async def legacy_check(lines: list[str], allergens: list[str]) -> list[set[str]]:
    numbered = "\n".join(f"{index + 1}. {line}" for index, line in enumerate(lines))
    prompt = f"Allergens to check: {', '.join(allergens)}\n\nIngredients:\n{numbered}"
    client = gemini._build_client()
    response = await gemini._with_retry(lambda: client.models.generate_content(
        model=gemini._DEFAULT_MECHANICAL_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=LEGACY_SYSTEM,
            response_mime_type="application/json",
            response_schema=_LegacyResult,
        ),
    ))
    flags = _LegacyResult.model_validate(json.loads(response.text)).results[: len(lines)]
    flags += [_LegacyFlag()] * (len(lines) - len(flags))
    filtered = gemini._discard_unsubstantiated_allergen_flags(
        lines, [gemini._IngredientFlag(allergens=[flag.allergen] if flag.allergen in ALLERGENS else []) for flag in flags],
    )
    return [set(flag.allergens) for flag in filtered]


def recipe_lines(expectation: dict) -> list[str]:
    components = ((expectation or {}).get("recipe") or {}).get("components", [])
    return [item["text"] for component in components for item in component.get("ingredients", [])]


async def compare_fixture(name: str, lines: list[str], allergens: list[str]) -> list[tuple[str, str, set[str], set[str], set[str]]]:
    old = await legacy_check(lines, allergens)
    new_flags = await gemini.analyze_allergens(lines)
    rows = []
    for line, before, flag in zip(lines, old, new_flags):
        after = set(flag.allergens)
        rows.append((name, line, before, after & set(allergens), after - set(allergens)))
    return rows


def format_row(row: tuple[str, str, set[str], set[str], set[str]]) -> str:
    _, line, old, new, extra = row
    marker = "=" if old == new else ("+" if new > old else "-" if new < old else "~")
    return f"{marker} {line[:60]:<60} old={sorted(old)} new={sorted(new)} extra={sorted(extra)}"


async def main(limit: int | None, offset: int, allergens: list[str]) -> None:
    expectations = json.loads(EXPECTATIONS.read_text(encoding="utf-8"))["expectations"]
    names = sorted(expectations)[offset:][:limit]
    rows = []
    for name in names:
        lines = recipe_lines(expectations[name])
        if not lines:
            continue
        print(f"\n== {name}")
        fixture_rows = await compare_fixture(name, lines, allergens)
        rows.extend(fixture_rows)
        for row in fixture_rows:
            if row[2] != row[3] or row[4]:
                print(format_row(row))

    lost = [row for row in rows if row[2] - row[3]]
    gained = [row for row in rows if row[3] - row[2]]
    false_gluten = [row for row in gained if "gluten" in row[3] - row[2]]
    print(f"\nlines={len(rows)} lost_allergen={len(lost)} gained_allergen={len(gained)} new_gluten={len(false_gluten)}")
    print("Review every new_gluten and lost_allergen row by hand: new gluten on sauces is a precision regression.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--limit", type=int, help="Compare at most this many fixtures")
    parser.add_argument("--offset", type=int, default=0, help="Skip this many sorted fixtures")
    parser.add_argument("--allergens", default=",".join(DEFAULT_ALLERGENS), help="Comma-separated allergens the legacy prompt checks")
    args = parser.parse_args()
    selected = [value.strip() for value in args.allergens.split(",") if value.strip()]
    unknown = set(selected) - set(ALLERGENS)
    if unknown:
        parser.error(f"unknown allergens: {sorted(unknown)}")
    asyncio.run(main(args.limit, args.offset, selected))
