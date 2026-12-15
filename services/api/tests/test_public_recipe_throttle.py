from unittest.mock import MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import rate_limit
from api.database import get_async_session
from api.routes import public_recipes


class FakeSession:
    def __init__(self, found: bool) -> None:
        self.found = found

    async def execute(self, _statement):
        result = MagicMock()
        result.one_or_none.return_value = (MagicMock(expires_at=None), _recipe()) if self.found else None
        return result


def _recipe():
    recipe = MagicMock()
    recipe.title = "Soup"
    recipe.servings = 2
    recipe.total_time_minutes = 10
    recipe.total_time_provenance = None
    for name in ("kcal_per_serving", "protein_per_serving", "fat_per_serving", "carbs_per_serving",
                 "overview", "source_notes", "thumbnail_url", "source_url"):
        setattr(recipe, name, None)
    recipe.nutrition_provenance = None
    recipe.nutrition_status = None
    recipe.allergen_status = None
    recipe.components = []
    recipe.taxonomy = {}
    return recipe


def _client(found: bool) -> TestClient:
    app = FastAPI()
    app.include_router(public_recipes.router, prefix="/api")
    app.dependency_overrides[get_async_session] = lambda: FakeSession(found)
    # Peer is the trusted proxy; the client IP comes from X-Forwarded-For.
    return TestClient(app, client=("127.0.0.1", 5000))


@pytest.fixture(autouse=True)
def fresh_limiter():
    rate_limit.limiter.reset()
    yield
    rate_limit.limiter.reset()


def test_normal_fetch_works_with_no_store():
    response = _client(True).get("/api/public/recipes/abc", headers={"x-forwarded-for": "203.0.113.1"})
    assert response.status_code == 200
    assert response.json()["title"] == "Soup"
    assert response.headers["cache-control"] == "no-store"


def test_unknown_token_404_has_no_store():
    response = _client(False).get("/api/public/recipes/nope", headers={"x-forwarded-for": "203.0.113.2"})
    assert response.status_code == 404
    assert response.headers["cache-control"] == "no-store"


def test_lookup_limit_returns_429_with_retry_after():
    client = _client(True)
    headers = {"x-forwarded-for": "203.0.113.3"}
    for _ in range(60):
        assert client.get("/api/public/recipes/abc", headers=headers).status_code == 200
    blocked = client.get("/api/public/recipes/abc", headers=headers)
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) >= 1
    assert blocked.headers["cache-control"] == "no-store"
    # Another IP is unaffected.
    assert client.get("/api/public/recipes/abc", headers={"x-forwarded-for": "203.0.113.4"}).status_code == 200


def test_unknown_tokens_hit_stricter_limit():
    client = _client(False)
    headers = {"x-forwarded-for": "203.0.113.5"}
    for _ in range(10):
        assert client.get("/api/public/recipes/nope", headers=headers).status_code == 404
    blocked = client.get("/api/public/recipes/nope", headers=headers)
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) >= 1


def test_spoofed_forwarded_for_ignored_from_untrusted_peer():
    app = FastAPI()
    app.include_router(public_recipes.router, prefix="/api")
    app.dependency_overrides[get_async_session] = lambda: FakeSession(False)
    client = TestClient(app, client=("8.8.8.8", 5000))
    for index in range(10):
        client.get("/api/public/recipes/nope", headers={"x-forwarded-for": f"1.1.1.{index}"})
    assert client.get("/api/public/recipes/nope", headers={"x-forwarded-for": "1.1.1.99"}).status_code == 429
