import pytest
from pydantic import ValidationError

from api.models import ImportRequest, LinkedRecipeImportRequest, RecipeSaveRequest, SaveComponent
from api.safe_url import MAX_URL_LENGTH, validate_http_url


@pytest.mark.parametrize("url", ["https://example.com/a?b=1", "http://example.com", "HTTPS://Example.com/x", ""])
def test_accepts_http_urls(url):
    assert validate_http_url(url) == url


@pytest.mark.parametrize("url", [
    "javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>", "file:///etc/passwd",
    "//example.com", "example.com", "https://", "https://example.com/" + "a" * MAX_URL_LENGTH,
])
def test_rejects_unsafe_urls(url):
    with pytest.raises(ValueError):
        validate_http_url(url)


def test_strips_surrounding_whitespace():
    assert validate_http_url(" https://example.com/x \n") == "https://example.com/x"


@pytest.mark.parametrize("url", ["   ", " \t\n "])
def test_all_whitespace_becomes_empty(url):
    assert validate_http_url(url) == ""


def test_import_request_rejects_bad_scheme():
    assert ImportRequest(url="https://example.com/r").url == "https://example.com/r"
    with pytest.raises(ValidationError):
        ImportRequest(url="javascript:alert(1)")
    with pytest.raises(ValidationError):
        LinkedRecipeImportRequest(url="data:text/html,x")


def test_save_request_rejects_bad_source_url():
    with pytest.raises(ValidationError):
        RecipeSaveRequest(title="t", components=[], source_url="javascript:alert(1)")
    assert RecipeSaveRequest(title="t", components=[], source_url=None).source_url is None


BASE = {"name": "n", "yield_note": "", "ingredients": [], "steps": []}


def test_save_component_links_validated():
    with pytest.raises(ValidationError):
        SaveComponent.model_validate({**BASE, "ingredient_links": ["https://ok.example", "javascript:alert(1)"]})
    assert SaveComponent.model_validate({**BASE, "ingredient_links": ["https://ok.example", None]}).ingredient_links == ["https://ok.example", None]
