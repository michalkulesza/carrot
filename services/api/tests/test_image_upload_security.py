import io
import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from PIL import Image

from api.routes import images
from api.routes.images import upload_thumbnail


class FakeSession:
    """scalar() returns queued values in call order: existence check, then write-access check."""

    def __init__(self, *results):
        self.results = list(results)

    async def scalar(self, _statement):
        return self.results.pop(0)


class FakeFile:
    def __init__(self, data: bytes):
        self.buf = io.BytesIO(data)

    async def read(self, size: int = -1) -> bytes:
        return self.buf.read(size)


def png_bytes(size=(8, 8)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, "red").save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(autouse=True)
def fake_r2(monkeypatch):
    uploads = []
    monkeypatch.setattr(images, "settings", SimpleNamespace(r2_configured=True))

    def fake_upload(data, recipe_id):
        uploads.append(recipe_id)
        return f"https://cdn.example/thumbnails/{recipe_id}/x.jpg"

    monkeypatch.setattr(images.r2, "upload_image", fake_upload)
    return uploads


async def call(session, data: bytes, recipe_id=None):
    return await upload_thumbnail(
        recipe_id=str(uuid.uuid4()) if recipe_id is None else str(recipe_id),
        file=FakeFile(data),
        user=SimpleNamespace(id=uuid.uuid4()),
        session=session,
        household_id=uuid.uuid4(),
    )


@pytest.mark.asyncio
async def test_owner_happy_path(fake_r2):
    rid = uuid.uuid4()
    result = await call(FakeSession(rid, rid), png_bytes(), rid)
    assert result["url"].endswith(f"{rid}/x.jpg")
    assert fake_r2 == [str(rid)]


@pytest.mark.asyncio
async def test_unsaved_recipe_id_allowed(fake_r2):
    result = await call(FakeSession(None), png_bytes())
    assert "url" in result


@pytest.mark.asyncio
async def test_non_owner_gets_404(fake_r2):
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(uuid.uuid4(), None), png_bytes())
    assert exc.value.status_code == 404
    assert fake_r2 == []


@pytest.mark.asyncio
async def test_oversize_gets_413(monkeypatch, fake_r2):
    monkeypatch.setattr(images, "MAX_UPLOAD_BYTES", 1024)
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(None), b"\0" * 5000)
    assert exc.value.status_code == 413
    assert fake_r2 == []


@pytest.mark.asyncio
async def test_non_image_gets_400(fake_r2):
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(None), b"<html>not an image</html>")
    assert exc.value.status_code == 400
    assert fake_r2 == []


@pytest.mark.asyncio
async def test_unsupported_format_gets_415(fake_r2):
    buf = io.BytesIO()
    Image.new("RGB", (4, 4)).save(buf, format="GIF")
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(None), buf.getvalue())
    assert exc.value.status_code == 415


@pytest.mark.asyncio
async def test_decompression_bomb_dimensions_rejected(monkeypatch, fake_r2):
    monkeypatch.setattr(images, "MAX_UPLOAD_PIXELS", 50)
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(None), png_bytes((20, 20)))
    assert exc.value.status_code == 400
    assert fake_r2 == []


@pytest.mark.asyncio
async def test_legacy_temp_id_skips_db_and_never_hits_key(fake_r2):
    result = await call(FakeSession(), png_bytes(), "temp-abc123-x9y8z7")
    assert "temp" not in fake_r2[0]
    uuid.UUID(fake_r2[0])
    assert "url" in result


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", ["../etc", "temp-", "temp-a/b", "temp-a b", "x" * 10, "temp-" + "a" * 65, ""])
async def test_other_recipe_ids_rejected(bad, fake_r2):
    with pytest.raises(HTTPException) as exc:
        await call(FakeSession(), png_bytes(), bad)
    assert exc.value.status_code == 422
    assert fake_r2 == []
