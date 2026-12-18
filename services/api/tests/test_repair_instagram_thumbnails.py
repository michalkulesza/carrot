import importlib.util
import io
import os
import uuid
from collections import namedtuple
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock
from urllib.parse import urlsplit

import httpx
import pytest
from botocore.exceptions import ClientError
from PIL import Image
from sqlalchemy import select, text, update
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.sql.dml import Update

from api.models import Recipe
from api.services.scraper import ScrapeCreatorsHttpError

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
spec = importlib.util.spec_from_file_location("repair_instagram_thumbnails", SCRIPTS / "repair_instagram_thumbnails.py")
repair = importlib.util.module_from_spec(spec)
spec.loader.exec_module(repair)

NOW = 2_000_000_000
R2 = "https://images.example"
EXPIRED = f"https://scontent.cdninstagram.com/v/t51/a.jpg?oe={NOW - 100:x}&sig=SECRET"
FRESH = f"https://scontent.cdninstagram.com/v/t51/b.jpg?oe={NOW + 100000:x}&sig=SECRET2"
POST_A = "https://www.instagram.com/reel/AAA111/"
POST_B = "https://www.instagram.com/reel/BBB222/"
POST_C = "https://www.instagram.com/reel/CCC333/"


def _jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (20, 20), "red").save(buf, format="JPEG")
    return buf.getvalue()


JPEG = _jpeg()


def _status_error(status: int, cls=httpx.HTTPStatusError) -> Exception:
    request = httpx.Request("GET", "https://api.scrapecreators.com/v1/instagram/post?url=SIGNED-SECRET")
    response = httpx.Response(status, request=request)
    if cls is ScrapeCreatorsHttpError:
        return ScrapeCreatorsHttpError(response, "https://api.scrapecreators.com/v1/instagram/post")
    return httpx.HTTPStatusError("Client error for url SIGNED-SECRET?oe=1", request=request, response=response)


class FakeDB:
    """In-memory stand-in for async_session_maker that evaluates the script's real statements."""

    def __init__(self) -> None:
        self.rows: dict[uuid.UUID, dict] = {}
        self.open_sessions = 0
        self.updates: list = []
        self.commit_error: Exception | None = None
        self.commit_lands = True

    def add(self, thumbnail: str | None = EXPIRED, source: str | None = POST_A) -> uuid.UUID:
        recipe_id = uuid.uuid4()
        self.rows[recipe_id] = {
            "id": recipe_id, "thumbnail_url": thumbnail, "source_url": source,
            "title": "T", "edit_version": 1, "updated_at": "t0",
        }
        return recipe_id

    def __call__(self) -> "FakeSession":
        return FakeSession(self)


class FakeSession:
    def __init__(self, db: FakeDB) -> None:
        self.db = db
        self.pending: list = []

    async def __aenter__(self):
        self.db.open_sessions += 1
        return self

    async def __aexit__(self, *exc):
        self.db.open_sessions -= 1

    def _select_rows(self, statement) -> list[dict]:
        params = statement.compile().params
        names = [d["name"] for d in statement.column_descriptions]
        rows = list(self.db.rows.values())
        ids = next((v for k, v in params.items() if k.startswith("id_")), None)
        if ids is not None:
            rows = [r for r in rows if r["id"] in set(ids)]
        if names == ["id", "thumbnail_url", "source_url"]:
            hosts = [v for k, v in params.items() if k.startswith("thumbnail_url")]
            rows = [r for r in rows if r["thumbnail_url"] and any(h in r["thumbnail_url"] for h in hosts)]
        return rows

    async def execute(self, statement):
        if isinstance(statement, Update):
            params = statement.compile().params
            matched = [
                r for r in self.db.rows.values()
                if r["id"] == params["id_1"] and r["thumbnail_url"] == params["thumbnail_url_1"]
            ]
            self.db.updates.append(statement)
            self.pending.extend((r, params["thumbnail_url"]) for r in matched)
            return SimpleNamespace(rowcount=len(matched))
        names = [d["name"] for d in statement.column_descriptions]
        row = namedtuple("Row", names)
        rows = self._select_rows(statement)
        return SimpleNamespace(all=lambda: [row(*(r[n] for n in names)) for r in rows])

    async def scalars(self, statement):
        return [r["id"] for r in self._select_rows(statement)]

    async def scalar(self, statement):
        value = statement.compile().params["thumbnail_url_1"]
        return any(r["thumbnail_url"] == value for r in self.db.rows.values())

    async def commit(self):
        if self.db.commit_error is not None and not self.db.commit_lands:
            raise self.db.commit_error
        for row, url in self.pending:
            row["thumbnail_url"] = url
        self.pending = []
        if self.db.commit_error is not None:
            raise self.db.commit_error


class Env:
    def __init__(self, monkeypatch) -> None:
        self.db = FakeDB()
        self.posts: dict[str, object] = {}  # url -> ReelMetadata-like or exception
        self.lookups: list[str] = []
        self.uploads: list[tuple[bytes, str]] = []
        self.deleted: list[str] = []
        self.image = AsyncMock(side_effect=self._image)
        self.image_error: Exception | None = None
        self.image_content = JPEG
        self.upload_error: Exception | None = None
        self.client_headers: dict | None = None
        env = self

        class FakeClient:
            def __init__(self) -> None:
                self._headers = {"x-api-key": "k", "x-cache-max-age": "30d"}

            async def fetch_reel(self, url):
                assert env.db.open_sessions == 0
                env.lookups.append(url)
                result = env.posts[url]
                if isinstance(result, Exception):
                    raise result
                return result

        monkeypatch.setattr(repair, "ScrapeCreatorsClient", FakeClient)
        monkeypatch.setattr(repair, "async_session_maker", self.db)
        monkeypatch.setattr(repair, "fetch_image", self.image)
        monkeypatch.setattr(repair.r2, "upload_image", self._upload)
        monkeypatch.setattr(repair.r2, "delete_image", self.deleted.append)
        for name, value in {
            "scrapecreators_api_key": "key", "r2_endpoint_url": "https://r2.example", "r2_access_key_id": "a",
            "r2_bucket_name": "b", "r2_public_url": R2,
        }.items():
            monkeypatch.setattr(repair.settings, name, value)

    async def _image(self, url):
        assert self.db.open_sessions == 0
        if self.image_error:
            raise self.image_error
        return SimpleNamespace(content=self.image_content)

    def _upload(self, data, recipe_id):
        assert self.db.open_sessions == 0
        if self.upload_error:
            raise self.upload_error
        self.uploads.append((data, recipe_id))
        return f"{R2}/thumbnails/{recipe_id}/{uuid.uuid4()}.jpg"

    def post(self, url, thumbnail: str | None = FRESH):
        self.posts[url] = SimpleNamespace(thumbnail_url=thumbnail)

    async def run(self, **kwargs) -> int:
        return await repair.main(now=NOW, **kwargs)


@pytest.fixture
def env(monkeypatch):
    return Env(monkeypatch)


def _unchanged(env: Env, recipe_id: uuid.UUID, thumbnail: str = EXPIRED) -> bool:
    row = env.db.rows[recipe_id]
    return row["thumbnail_url"] == thumbnail and row["edit_version"] == 1 and row["updated_at"] == "t0"


@pytest.mark.asyncio
async def test_candidate_selection(env) -> None:
    expired = env.db.add()
    fbcdn = env.db.add(f"https://video.fbcdn.net/x.jpg?oe={NOW - 5:x}")
    env.db.add(FRESH)
    env.db.add("https://scontent.cdninstagram.com/x.jpg")
    env.db.add("https://scontent.cdninstagram.com/x.jpg?oe=zzz")
    env.db.add("https://scontent.cdninstagram.com/x.jpg?oe=0x10")
    env.db.add(f"{R2}/thumbnails/a.jpg")
    env.db.add(f"https://example.com/x.jpg?oe={NOW - 5:x}")
    env.db.add(f"https://evil-cdninstagram.com.example/x.jpg?oe={NOW - 5:x}")
    env.db.add(f"https://scontent.cdninstagram.com.evil.example/x.jpg?oe={NOW - 5:x}")
    env.db.add(f"ftp://scontent.cdninstagram.com/x.jpg?oe={NOW - 5:x}")
    env.db.add(None)

    candidates, skipped = await repair.read_candidates(set(), NOW)

    assert [c.id for c in candidates] == [expired, fbcdn]
    assert skipped == []


@pytest.mark.asyncio
async def test_list_mode_touches_nothing(env, capsys) -> None:
    first = env.db.add()
    env.db.add(FRESH)

    assert await env.run() == 0

    out = capsys.readouterr().out
    assert f"{first} AAA111" in out and "1 post lookup" in out
    assert env.lookups == [] and env.uploads == [] and env.db.updates == [] and env.image.await_count == 0


@pytest.mark.asyncio
async def test_probe_looks_up_but_writes_nothing(env, capsys) -> None:
    ok = env.db.add()
    bad = env.db.add(source=POST_B)
    env.post(POST_A)
    env.post(POST_B, thumbnail=None)

    assert await env.run(probe=True) == 0

    out = capsys.readouterr().out
    assert "recoverable=1 skipped=0 unrecoverable=1 not_attempted=0" in out
    assert f"failed {bad}: post no longer exposes an image" in out
    assert env.lookups == [POST_A, POST_B] and env.uploads == [] and env.db.updates == []
    assert _unchanged(env, ok) and _unchanged(env, bad)


@pytest.mark.asyncio
async def test_two_recipes_one_post_share_one_lookup_and_download(env, capsys) -> None:
    first, second = env.db.add(), env.db.add()
    env.post(POST_A)

    assert await env.run(apply=True) == 0

    assert env.lookups == [POST_A] and env.image.await_count == 1
    assert sorted(recipe for _, recipe in env.uploads) == sorted([str(first), str(second)])
    urls = {env.db.rows[i]["thumbnail_url"] for i in (first, second)}
    assert len(urls) == 2 and all(u.startswith(f"{R2}/thumbnails/") for u in urls)
    assert "repaired=2 skipped=0 failed=0 not_attempted=0" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_apply_changes_only_thumbnail(env) -> None:
    recipe_id = env.db.add()
    env.post(POST_A)

    await env.run(apply=True)

    row = env.db.rows[recipe_id]
    assert row["thumbnail_url"].startswith(R2) and row["edit_version"] == 1 and row["updated_at"] == "t0"
    sql = str(env.db.updates[0].compile(dialect=postgresql.dialect()))
    assert sql.split(" WHERE ")[0].split(" SET ")[1] == "thumbnail_url=%(thumbnail_url)s, updated_at=recipes.updated_at"
    assert "thumbnail_url = " in sql.split(" WHERE ")[1]  # guarded by the exact expired URL


@pytest.mark.asyncio
@pytest.mark.parametrize("failure, reason", [
    ("lookup", "lookup failed: HTTP 404"),
    ("no_image", "post no longer exposes an image"),
    ("expired", "provider returned an expired image link"),
    ("download", "image download failed: HTTP 403"),
    ("undecodable", "image is not decodable: UnidentifiedImageError"),
    ("upload", "upload failed: RuntimeError"),
])
async def test_failures_leave_the_row_unchanged(env, capsys, failure, reason) -> None:
    recipe_id = env.db.add()
    env.post(POST_A, thumbnail=None if failure == "no_image" else EXPIRED if failure == "expired" else FRESH)
    if failure == "lookup":
        env.posts[POST_A] = _status_error(404, ScrapeCreatorsHttpError)
    elif failure == "download":
        env.image_error = _status_error(403)
    elif failure == "undecodable":
        env.image_content = b"not an image"
    elif failure == "upload":
        env.upload_error = RuntimeError("boom")

    assert await env.run(apply=True) == 0

    out = capsys.readouterr().out
    assert f"failed {recipe_id}: {reason}" in out and "failed=1" in out
    assert _unchanged(env, recipe_id) and env.deleted == []
    assert "SECRET" not in out and "oe=" not in out


@pytest.mark.asyncio
async def test_concurrent_edit_is_not_overwritten_and_new_object_is_deleted(env, capsys) -> None:
    recipe_id = env.db.add()
    env.post(POST_A)

    async def edit_during_download(url):
        row = env.db.rows[recipe_id]
        row["thumbnail_url"], row["edit_version"] = "https://user.example/mine.jpg", 2
        return SimpleNamespace(content=JPEG)

    env.image.side_effect = edit_during_download

    await env.run(apply=True)

    row = env.db.rows[recipe_id]
    assert row["thumbnail_url"] == "https://user.example/mine.jpg" and row["edit_version"] == 2
    assert len(env.deleted) == 1 and env.deleted[0].startswith(f"{R2}/thumbnails/{recipe_id}/")
    assert f"skipped {recipe_id}: changed while the image was being copied" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_recipe_changed_before_lookup_costs_no_credit(env, monkeypatch, capsys) -> None:
    recipe_id = env.db.add()
    env.post(POST_A)
    original = repair.read_candidates

    async def read_then_edit(*args):
        result = await original(*args)
        env.db.rows[recipe_id]["thumbnail_url"] = "https://user.example/mine.jpg"
        return result

    monkeypatch.setattr(repair, "read_candidates", read_then_edit)
    await env.run(apply=True)

    assert env.lookups == [] and f"skipped {recipe_id}: changed since it was read" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_ambiguous_commit_keeps_an_object_a_row_references(env, capsys) -> None:
    recipe_id = env.db.add()
    env.post(POST_A)
    env.db.commit_error, env.db.commit_lands = SQLAlchemyError("lost"), True

    assert await env.run(apply=True) == 1

    assert env.db.rows[recipe_id]["thumbnail_url"].startswith(R2) and env.deleted == []
    assert "Stopping early" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_failed_commit_that_did_not_land_deletes_the_new_object(env) -> None:
    recipe_id = env.db.add()
    env.post(POST_A)
    env.db.commit_error, env.db.commit_lands = SQLAlchemyError("lost"), False

    assert await env.run(apply=True) == 1

    assert _unchanged(env, recipe_id) and len(env.deleted) == 1


@pytest.mark.asyncio
async def test_rerun_makes_no_lookups(env, capsys) -> None:
    env.db.add()
    env.post(POST_A)
    await env.run(apply=True)
    assert env.lookups == [POST_A]

    await env.run(apply=True)

    assert env.lookups == [POST_A] and "repaired=0" in capsys.readouterr().out


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [401, 402, 429])
async def test_stop_statuses_end_the_run_early(env, capsys, status) -> None:
    first = env.db.add(source=POST_A)
    env.db.add(source=POST_B)
    env.db.add(source=POST_C)
    env.posts[POST_A] = _status_error(status, ScrapeCreatorsHttpError)

    assert await env.run(apply=True) == 1

    out = capsys.readouterr().out
    assert env.lookups == [POST_A]
    assert "repaired=0 skipped=0 failed=1 not_attempted=2" in out
    assert f"failed {first}: lookup failed: HTTP {status}" in out


@pytest.mark.asyncio
async def test_404_only_fails_that_post(env, capsys) -> None:
    env.db.add(source=POST_A)
    ok = env.db.add(source=POST_B)
    env.posts[POST_A] = _status_error(404, ScrapeCreatorsHttpError)
    env.post(POST_B)

    assert await env.run(apply=True) == 0

    assert "repaired=1 skipped=0 failed=1 not_attempted=0" in capsys.readouterr().out
    assert env.db.rows[ok]["thumbnail_url"].startswith(R2)


@pytest.mark.asyncio
async def test_storage_outage_stops_before_spending_more_credits(env, capsys) -> None:
    recipe_id = env.db.add(source=POST_A)
    env.db.add(source=POST_B)
    env.post(POST_A)
    env.upload_error = ClientError({"Error": {"Code": "500"}}, "PutObject")

    assert await env.run(apply=True) == 1

    assert env.lookups == [POST_A] and _unchanged(env, recipe_id)
    assert "failed=1 not_attempted=1" in capsys.readouterr().out


@pytest.mark.asyncio
async def test_limit_counts_only_expired_recipes(env) -> None:
    env.db.add(FRESH, source=POST_A)
    second = env.db.add(source=POST_B)
    env.db.add(source=POST_C)
    env.post(POST_B)

    await env.run(apply=True, limit=1)

    assert env.lookups == [POST_B] and env.db.rows[second]["thumbnail_url"].startswith(R2)


@pytest.mark.asyncio
async def test_recipe_id_filter_reports_unselected_ids(env, capsys) -> None:
    wanted = env.db.add(source=POST_A)
    env.db.add(source=POST_B)
    unexpired = env.db.add(FRESH)
    missing = uuid.uuid4()

    await env.run(recipe_ids={wanted, unexpired, missing})

    out = capsys.readouterr().out
    assert f"{wanted} AAA111" in out and "BBB222" not in out
    assert f"skipped {unexpired}: thumbnail is not an expired Instagram link" in out
    assert f"skipped {missing}: not found" in out


@pytest.mark.asyncio
async def test_non_instagram_source_is_skipped_without_lookup(env, capsys) -> None:
    recipe_id = env.db.add(source="https://example.com/recipe")

    await env.run(probe=True)

    assert env.lookups == [] and f"skipped {recipe_id}: source is not an Instagram post" in capsys.readouterr().out


@pytest.mark.asyncio
@pytest.mark.parametrize("apply, setting", [(False, "scrapecreators_api_key"), (True, "r2_public_url"), (True, "r2_bucket_name")])
async def test_missing_config_exits_before_any_lookup(env, monkeypatch, capsys, apply, setting) -> None:
    env.db.add()
    env.post(POST_A)
    monkeypatch.setattr(repair.settings, setting, "")

    assert await env.run(apply=apply, probe=not apply) == 2

    assert env.lookups == [] and env.uploads == []


def test_script_client_drops_the_cache_header() -> None:
    client = repair._uncached_client()
    assert "x-cache-max-age" not in client._headers and "x-api-key" in client._headers


@pytest.mark.asyncio
async def test_output_never_contains_signed_urls(env, capsys) -> None:
    env.db.add(source=POST_A)
    env.db.add(source=POST_B)
    env.post(POST_A)
    env.post(POST_B)
    env.image_error = _status_error(403)

    await env.run(probe=True)

    out = capsys.readouterr().out
    assert "SECRET" not in out and "http" not in out.replace("https://", "") and "oe=" not in out
    assert "image download failed: HTTP 403" in out


@pytest.mark.asyncio
async def test_database_outage_during_recheck_stops_before_spending_credits(monkeypatch, capsys) -> None:
    candidate = repair.Candidate(uuid.uuid4(), EXPIRED, POST_A)
    monkeypatch.setattr(repair, "read_candidates", AsyncMock(return_value=([candidate], [])))
    monkeypatch.setattr(repair, "config_problem", lambda _apply: None)
    monkeypatch.setattr(repair, "still_expired", AsyncMock(side_effect=SQLAlchemyError("SECRET")))
    fetch = AsyncMock()
    monkeypatch.setattr(repair, "fetch_replacement", fetch)

    assert await repair.main(apply=True, now=NOW) == 1

    output = capsys.readouterr().out
    assert "not_attempted=1" in output and "SECRET" not in output
    fetch.assert_not_awaited()


@pytest.mark.asyncio
async def test_isolated_postgres_apply_changes_only_thumbnail(monkeypatch) -> None:
    database_url = os.getenv("CARROT_ISOLATED_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("requires an isolated disposable Postgres database")
    parsed = urlsplit(database_url)
    assert parsed.hostname in {"localhost", "127.0.0.1"}
    assert parsed.port != 5432
    assert parsed.path.lstrip("/").startswith("carrot_extraction_v2_test_")
    from api.database import Base

    engine = create_async_engine(database_url)
    maker = async_sessionmaker(engine, expire_on_commit=False)
    lookups: list[str] = []
    try:
        async with engine.begin() as connection:
            await connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await connection.run_sync(Base.metadata.create_all)
        first, second = uuid.uuid4(), uuid.uuid4()
        source = f"https://www.instagram.com/reel/PG{uuid.uuid4().hex[:8]}/"
        async with maker() as session:
            session.add_all([
                Recipe(id=recipe_id, title=f"repair test {recipe_id}", source_url=source, thumbnail_url=EXPIRED, edit_version=3)
                for recipe_id in (first, second)
            ])
            await session.commit()

        async def snapshot(recipe_id):
            async with maker() as session:
                row = (await session.execute(select(Recipe.__table__).where(Recipe.id == recipe_id))).mappings().one()
            return dict(row)

        before = await snapshot(first)

        class Client:
            _headers: dict = {}

            async def fetch_reel(self, url):
                lookups.append(url)
                return SimpleNamespace(thumbnail_url=FRESH)

        async def download(url):
            async with maker() as session:  # a user edits the second recipe while the image is fetched
                await session.execute(
                    update(Recipe).where(Recipe.id == second).values(thumbnail_url="https://user.example/mine.jpg", edit_version=4)
                )
                await session.commit()
            return SimpleNamespace(content=JPEG)

        deleted: list[str] = []
        monkeypatch.setattr(repair, "async_session_maker", maker)
        monkeypatch.setattr(repair, "ScrapeCreatorsClient", Client)
        monkeypatch.setattr(repair, "fetch_image", download)
        monkeypatch.setattr(repair.r2, "upload_image", lambda data, recipe_id: f"{R2}/thumbnails/{recipe_id}/{uuid.uuid4()}.jpg")
        monkeypatch.setattr(repair.r2, "delete_image", deleted.append)
        for name, value in {
            "scrapecreators_api_key": "key", "r2_endpoint_url": "https://r2.example", "r2_access_key_id": "a",
            "r2_bucket_name": "b", "r2_public_url": R2,
        }.items():
            monkeypatch.setattr(repair.settings, name, value)

        assert await repair.main(apply=True, recipe_ids={first, second}, now=NOW) == 0

        after = await snapshot(first)
        assert after["thumbnail_url"].startswith(f"{R2}/thumbnails/{first}/")
        assert {k: v for k, v in after.items() if k != "thumbnail_url"} == {k: v for k, v in before.items() if k != "thumbnail_url"}
        edited = await snapshot(second)
        assert edited["thumbnail_url"] == "https://user.example/mine.jpg" and edited["edit_version"] == 4
        assert len(deleted) == 1 and deleted[0].startswith(f"{R2}/thumbnails/{second}/")

        assert await repair.main(apply=True, recipe_ids={first, second}, now=NOW) == 0
        assert len(lookups) == 1
    finally:
        async with maker() as session:
            await session.execute(text("DELETE FROM recipes WHERE title LIKE 'repair test %'"))
            await session.commit()
        await engine.dispose()
