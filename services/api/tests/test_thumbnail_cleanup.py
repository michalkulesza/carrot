import asyncio
import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from api.config import settings
from api.services import r2
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnail

PUBLIC = "https://images.example"
VICTIM_URL = f"{PUBLIC}/thumbnails/victim-recipe/0b6f4f5e-8c1a-4d2b-9e3f-1a2b3c4d5e6f.jpg"
OWN_URL = f"{PUBLIC}/thumbnails/my-recipe/1c7a5a6f-9d2b-4e3c-8f40-2b3c4d5e6f70.jpg"


class FakeSession:
    """Answers the 'is this URL still referenced' query from the thumbnail_urls of live recipe rows."""

    def __init__(self, *thumbnail_urls):
        self.thumbnail_urls = list(thumbnail_urls)

    @asynccontextmanager
    async def begin_nested(self):
        yield

    async def scalar(self, statement):
        url = statement.compile().params["thumbnail_url_1"]
        return url in self.thumbnail_urls


@pytest.fixture
def s3(monkeypatch):
    client = Mock()
    monkeypatch.setattr(r2, "_s3_client", lambda: client)
    monkeypatch.setattr(settings, "r2_bucket_name", "bucket")
    monkeypatch.setattr(settings, "r2_public_url", PUBLIC)
    monkeypatch.setattr(settings, "r2_endpoint_url", "https://r2.example")
    monkeypatch.setattr(settings, "r2_access_key_id", "key")
    return client


async def _deleted_keys(s3) -> list[str]:
    pending = [t for t in asyncio.all_tasks() if t is not asyncio.current_task()]
    await asyncio.gather(*pending)
    return [c.kwargs["Key"] for c in s3.delete_object.call_args_list]


@pytest.mark.asyncio
async def test_attacker_swapping_away_from_victim_url_keeps_victim_object(s3) -> None:
    # Attacker set the victim's public URL on their own recipe, then changed it: the victim's
    # recipe still references the URL, so nothing may be deleted.
    session = FakeSession(VICTIM_URL, OWN_URL)

    await delete_unreferenced_thumbnail(session, VICTIM_URL)

    assert await _deleted_keys(s3) == []


@pytest.mark.asyncio
async def test_replaced_own_upload_is_deleted_with_small_variant(s3) -> None:
    session = FakeSession(VICTIM_URL)

    await delete_unreferenced_thumbnail(session, OWN_URL)

    key = OWN_URL.removeprefix(f"{PUBLIC}/")
    assert await _deleted_keys(s3) == [key, key.replace(".jpg", "_sm.jpg")]


@pytest.mark.asyncio
async def test_url_shared_by_a_copy_is_kept_while_referenced(s3) -> None:
    # e.g. a household-leave or public-save copy still points at the original's thumbnail.
    session = FakeSession(OWN_URL)

    await delete_unreferenced_thumbnail(session, OWN_URL)

    assert await _deleted_keys(s3) == []


@pytest.mark.asyncio
@pytest.mark.parametrize("url", [
    VICTIM_URL.replace(".jpg", "_sm.jpg"),
    VICTIM_URL.replace(f"{PUBLIC}/", f"{PUBLIC}//"),
    f"{VICTIM_URL}?v=1",
    f"{PUBLIC}.evil.example/thumbnails/x/0b6f4f5e-8c1a-4d2b-9e3f-1a2b3c4d5e6f.jpg",
    f"{PUBLIC}/other/0b6f4f5e-8c1a-4d2b-9e3f-1a2b3c4d5e6f.jpg",
    f"{PUBLIC}/thumbnails/../secret.jpg",
    "https://cdn.example/photo.jpg",
])
async def test_variant_urls_of_a_victim_object_are_never_deleted(s3, url) -> None:
    # Unreferenced spellings that would otherwise map onto a victim's key (or a non-thumbnail key).
    session = FakeSession(VICTIM_URL)

    await delete_unreferenced_thumbnail(session, url)

    assert await _deleted_keys(s3) == []
    assert r2.thumbnail_key(url) is None


@pytest.mark.asyncio
async def test_noop_when_r2_not_configured(s3, monkeypatch) -> None:
    monkeypatch.setattr(settings, "r2_endpoint_url", "")

    await delete_unreferenced_thumbnail(FakeSession(), OWN_URL)

    assert await _deleted_keys(s3) == []


@pytest.mark.asyncio
async def test_failed_reference_check_keeps_the_photo_and_does_not_raise(s3) -> None:
    session = FakeSession()
    session.scalar = AsyncMock(side_effect=RuntimeError("database gone"))

    await delete_unreferenced_thumbnail(session, OWN_URL)

    assert await _deleted_keys(s3) == []


@pytest.mark.asyncio
async def test_orphan_sweep_leaves_photo_deletion_to_after_the_commit(s3) -> None:
    orphans = [SimpleNamespace(thumbnail_url=url) for url in (OWN_URL, OWN_URL, None)]
    session = AsyncMock()
    session.execute.return_value = Mock(**{"scalars.return_value.all.return_value": orphans})

    urls = await delete_orphan_recipes(session, [uuid.uuid4()])

    assert urls == {OWN_URL}
    assert session.delete.await_count == len(orphans)
    session.commit.assert_not_awaited()
    assert await _deleted_keys(s3) == []
