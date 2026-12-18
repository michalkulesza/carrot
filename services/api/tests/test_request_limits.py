import json
import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from api.body_limit import DEFAULT_MAX_BODY_BYTES, BodySizeLimitMiddleware, limit_for_path
from api.models import (
    MAX_INGREDIENT_LENGTH,
    DeviceSubscriptionCreate,
    ImportJobCreate,
    RecipeSaveRequest,
    SaveComponent,
    ShoppingListItemsCreate,
    ShoppingListItemUpdate,
)
from api.routes.export.common import _parse_month
from fastapi import HTTPException


def _component(**over):
    return {"name": "A", "yield_note": "", "ingredients": ["1 egg"], "steps": ["cook"], **over}


def test_recipe_save_accepts_normal_and_rejects_oversize():
    RecipeSaveRequest(title="T", components=[_component()])
    with pytest.raises(ValidationError):
        RecipeSaveRequest(title="t" * 301, components=[])
    with pytest.raises(ValidationError):
        RecipeSaveRequest(title="T", components=[_component()] * 51)
    with pytest.raises(ValidationError):
        RecipeSaveRequest(title="T", creator_handle="x" * 51, components=[])
    with pytest.raises(ValidationError):
        RecipeSaveRequest(title="T", overview="x" * 20_001, components=[])
    with pytest.raises(ValidationError):
        SaveComponent(**_component(ingredients=["x"] * 501))
    with pytest.raises(ValidationError):
        SaveComponent(**_component(steps=["x" * 5_001]))


def test_shopping_limits():
    with pytest.raises(ValidationError):
        ShoppingListItemUpdate(text="x" * (MAX_INGREDIENT_LENGTH + 1))
    items = [{"id": str(uuid.uuid4()), "text": "milk"} for _ in range(501)]
    with pytest.raises(ValidationError):
        ShoppingListItemsCreate(items=items)
    with pytest.raises(ValidationError):
        ShoppingListItemsCreate(items=[{"id": str(uuid.uuid4()), "text": "x" * (MAX_INGREDIENT_LENGTH + 1)}])


def test_shopping_list_accepts_any_saved_ingredient_line():
    line = "x" * MAX_INGREDIENT_LENGTH
    SaveComponent(**_component(ingredients=[line]))
    ShoppingListItemsCreate(items=[{"id": str(uuid.uuid4()), "text": line}])
    ShoppingListItemUpdate(text=line)


def test_device_subscription_limits():
    with pytest.raises(ValidationError):
        DeviceSubscriptionCreate(installation_id="i" * 256, token="t")


def _job(input_):
    return ImportJobCreate(kind="url", input=input_, idempotency_key=uuid.uuid4())


def test_import_job_input_shape_and_size():
    _job({"url": "https://example.com/r"})
    _job({"image_base64": "A" * 10_000_000, "mime_type": "image/jpeg"})
    with pytest.raises(ValidationError):
        _job({"url": "x" * 3000})
    with pytest.raises(ValidationError):
        _job({"text": "x" * 200_001})
    with pytest.raises(ValidationError):
        _job({str(i): "x" for i in range(11)})
    with pytest.raises(ValidationError):
        _job({"url": {"nested": "x"}})


def test_parse_month():
    assert _parse_month("2025-03") == (2025, 3)
    for bad in ("2025-13", "2025-00", "0-5", "10000-01", "abc", "2025"):
        with pytest.raises(HTTPException) as exc:
            _parse_month(bad)
        assert exc.value.status_code == 400


def _client() -> TestClient:
    app = FastAPI()
    app.add_middleware(BodySizeLimitMiddleware)

    @app.post("/api/echo")
    async def echo(request_body: dict):
        return {"ok": True}

    @app.post("/api/images/thumbnail")
    async def upload(request_body: dict):
        return {"ok": True}

    @app.get("/api/ping")
    async def ping():
        return {"ok": True}

    return TestClient(app)


def test_limit_for_path():
    assert limit_for_path("/api/recipes") == DEFAULT_MAX_BODY_BYTES
    assert limit_for_path("/api/images/thumbnail") > DEFAULT_MAX_BODY_BYTES
    assert limit_for_path("/api/imports/jobs/abc/captured-html") > DEFAULT_MAX_BODY_BYTES
    assert limit_for_path("/api/recipes/import") > DEFAULT_MAX_BODY_BYTES
    assert limit_for_path("/api/recipes/importer") == DEFAULT_MAX_BODY_BYTES


def test_content_length_over_limit_gets_413():
    big = json.dumps({"x": "a" * (DEFAULT_MAX_BODY_BYTES + 10)})
    assert _client().post("/api/echo", content=big, headers={"content-type": "application/json"}).status_code == 413


def test_small_body_and_get_pass():
    client = _client()
    assert client.post("/api/echo", json={"x": 1}).status_code == 200
    assert client.get("/api/ping").status_code == 200


def test_larger_allowance_for_upload_path():
    big = json.dumps({"x": "a" * (DEFAULT_MAX_BODY_BYTES + 10)})
    assert _client().post("/api/images/thumbnail", content=big, headers={"content-type": "application/json"}).status_code == 200


def test_chunked_body_without_content_length_is_counted():
    def chunks():
        yield b'{"x":"'
        for _ in range(3):
            yield b"a" * DEFAULT_MAX_BODY_BYTES
        yield b'"}'

    response = _client().post("/api/echo", content=chunks(), headers={"content-type": "application/json"})
    assert response.status_code == 413
