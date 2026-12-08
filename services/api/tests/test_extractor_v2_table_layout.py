"""Recipes laid out as a table whose <th> cells label the sections (e.g. ciasta.net)."""

from __future__ import annotations

from pathlib import Path

import pytest

from api.services.extraction_v2.contracts import ExtractionInput, LanguageResult
from api.services.extraction_v2.evidence import reference_matches
from api.services.extraction_v2.extractor import RecipeEvidenceExtractor
from api.services.extraction_v2.orchestrator import ExtractionDependencies, ExtractionOrchestrator
from api.services.html_cleaner import clean_html_body

FIXTURE = Path(__file__).parent / "fixtures" / "extraction_v2" / "html" / "ciasta-net-rolada.html"


class _Polish:
    def detect(self, text: str) -> LanguageResult:
        return LanguageResult(code="pl", confidence=0.99)


@pytest.mark.asyncio
async def test_ciasta_net_table_recipe_imports_completely() -> None:
    raw_html = FIXTURE.read_text(encoding="utf-8")
    orchestrator = ExtractionOrchestrator(ExtractionDependencies(
        extractor=RecipeEvidenceExtractor(), language_detector=_Polish(),
    ))

    outcome = await orchestrator.extract({
        "schema_version": 1, "kind": "html", "source_url": "https://www.ciasta.net/rolada.php",
        "capture": {"status": "complete"}, "html": raw_html,
    })

    assert outcome.outcome == "complete"
    recipe = outcome.recipe
    assert recipe.title == "Rolada biszkoptowa"
    ingredient_groups = [(component.name, [item.text for item in component.ingredients])
                         for component in recipe.components if component.ingredients]
    assert ingredient_groups == [
        ("CIASTO", [
            "10 dag mąki krupczatki lub tortowej", "15 dag cukru pudru", "5 żółtek", "7 białek",
            "1 łyżeczka proszku do pieczenia", "1 łyżka octu (pół na pół z wodą)",
        ]),
        ("MASA", [
            "1 kostka masła extra", "2 żółtka", "4 łyżki cukru", "1/2 szklanki mleka",
            "zmiksowane truskawki", "1 galaretka truskawkowa",
        ]),
    ]
    steps = [step.text for component in recipe.components for step in component.steps]
    assert len(steps) == 3
    assert steps[0].startswith("Wszystkie składniki na biszkopt")
    assert steps[1].startswith("Galaretkę przygotować")
    assert steps[2].startswith("Przy brzegu ciasta układamy galaretkę")
    # Tags and related-recipe links after the table are not method steps.
    assert not any("TAGI" in step or "rolada czekoladowa" in step for step in steps)
    cleaned = clean_html_body(raw_html)
    for component in recipe.components:
        for fact in [*component.ingredients, *component.steps]:
            assert fact.references
            assert all(reference_matches(reference, cleaned) for reference in fact.references)


@pytest.mark.asyncio
async def test_table_layout_pass_is_not_used_when_headings_already_extract() -> None:
    html = """
    <main><h2>Ingredients</h2><ul><li>1 onion</li></ul><h2>Instructions</h2><ol><li>Cook.</li></ol>
    <table><tr><th>Składniki:</th></tr><tr><td>2 eggs</td></tr><tr><th>Then:</th></tr><tr><td>Fry.</td></tr></table></main>
    """
    recipe = await RecipeEvidenceExtractor().extract_html(ExtractionInput(content=html, evidence_ids=["html"]))

    # The table pass would have read "2 eggs" as an ingredient.
    assert [item.text for component in recipe.components for item in component.ingredients] == ["1 onion"]


@pytest.mark.asyncio
async def test_table_without_an_ingredients_header_still_has_no_recipe() -> None:
    html = """
    <main><h1>Nutrition</h1><table><tr><th>Calories:</th></tr><tr><td>500 kcal</td></tr>
    <tr><th>Fat:</th></tr><tr><td>20 g</td></tr></table></main>
    """
    recipe = await RecipeEvidenceExtractor().extract_html(ExtractionInput(content=html, evidence_ids=["html"]))

    assert not any(component.ingredients or component.steps for component in recipe.components)


_RECIPE_TABLE = """<table><tr><th>Składniki:</th></tr><tr><td><ul><li>2 jajka</li><li>10 dag mąki</li></ul></td></tr>
<tr><th>Przepis:</th></tr><tr><td><p>Wymieszaj składniki.</p><p>Piec 30 minut.</p></td></tr>%s</table>"""


async def _extract(html: str):
    return await RecipeEvidenceExtractor().extract_html(ExtractionInput(content=html, evidence_ids=["html"]))


@pytest.mark.asyncio
async def test_nested_layout_table_does_not_swallow_recipe_table() -> None:
    html = f"<body><table><tr><td>{_RECIPE_TABLE % ''}</td></tr></table></body>"
    recipe = await _extract(html)

    ingredients = [item.text for c in recipe.components for item in c.ingredients]
    steps = [step.text for c in recipe.components for step in c.steps]
    assert ingredients == ["2 jajka", "10 dag mąki"]
    assert steps == ["Wymieszaj składniki.", "Piec 30 minut."]


@pytest.mark.asyncio
async def test_nutrition_header_after_method_does_not_become_steps() -> None:
    extra = "<tr><th>Wartości odżywcze:</th></tr><tr><td>500 kcal</td></tr>"
    recipe = await _extract(f"<body>{_RECIPE_TABLE % extra}</body>")

    steps = [step.text for c in recipe.components for step in c.steps]
    assert steps == ["Wymieszaj składniki.", "Piec 30 minut."]
