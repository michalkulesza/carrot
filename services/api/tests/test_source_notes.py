import pytest

from api.services.extraction_v2.source_notes import MAX_NOTES_CHARS, extract_source_notes


def test_wprm_notes_keep_paragraphs_lists_and_labels() -> None:
    html = """
    <div class="wprm-recipe-notes-container"><h3 class="wprm-recipe-header">Notes</h3>
    <div class="wprm-recipe-notes"><span style="display: block;"><strong>Store:</strong> keep it   cold.</span>
    <ul><li>First tip</li><li><p>Second tip</p></li></ul><p>Done.<br>Enjoy</p></div></div>
    """

    assert extract_source_notes(html) == "Store: keep it cold.\n- First tip\n- Second tip\nDone.\nEnjoy"


def test_wprm_notes_exclude_ingredient_equipment_and_private_notes() -> None:
    html = """
    <ul><li>1 cup flour <span class="wprm-recipe-ingredient-notes">sifted</span></li></ul>
    <div class="wprm-recipe-notes">
      <p>Public tip.</p>
      <div class="wprm-private-notes-container"><p>Secret</p></div>
      <span class="wprm-recipe-equipment-notes">tool note</span>
      <div class="cwp-private-notes">hidden</div>
    </div>
    """

    assert extract_source_notes(html) == "Public tip."


def test_ingredient_notes_alone_are_not_recipe_notes() -> None:
    html = '<li>1 cup flour <span class="wprm-recipe-ingredient-notes">sifted</span></li>'

    assert extract_source_notes(html) is None


def test_tasty_notes_body_preferred() -> None:
    html = """
    <div class="tasty-recipes-notes"><h3>Notes</h3><div class="tasty-recipes-notes-body"><p>Body tip.</p></div></div>
    """

    assert extract_source_notes(html) == "Body tip."


def test_tasty_notes_without_body_drop_leading_heading() -> None:
    html = '<div class="tasty-recipes-notes"><h4>Recipe Notes</h4><p>Use ripe fruit.</p></div>'

    assert extract_source_notes(html) == "Use ripe fruit."


@pytest.mark.parametrize("css_class", ["mv-create-notes", "cooked-recipe-notes"])
def test_other_plugin_notes(css_class: str) -> None:
    html = f'<div class="{css_class}"><h3>Notes</h3><p>Chill overnight.</p></div>'

    assert extract_source_notes(html) == "Chill overnight."


@pytest.mark.parametrize("html", [
    '<div class="wprm-recipe-notes"></div>',
    '<div class="wprm-recipe-notes"><h3>Notes</h3></div>',
    '<div class="tasty-recipes-notes"><p>Notes:</p></div>',
])
def test_empty_or_heading_only_notes_are_dropped(html: str) -> None:
    assert extract_source_notes(html) is None


@pytest.mark.parametrize("html", [
    '<div class="topnote">Serve warm.</div>',
    '<p class="recipe-tip">Use butter.</p>',
    '<div class="notes-section">Tips here</div>',
    '<div class="comment-notes"><p>Your email address will not be published.</p></div>',
    '<section class="recipe-notes"><p>Generic</p></section>',
])
def test_generic_note_like_classes_are_ignored(html: str) -> None:
    assert extract_source_notes(html) is None


def test_notes_are_capped() -> None:
    html = f'<div class="wprm-recipe-notes"><p>{"a" * (MAX_NOTES_CHARS + 500)}</p></div>'

    notes = extract_source_notes(html)

    assert notes is not None and len(notes) == MAX_NOTES_CHARS
