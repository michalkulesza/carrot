"""A photo shared by recipe copies stays in storage until the last recipe using it is gone.

Runs the real routes against a disposable Postgres (CARROT_ISOLATED_TEST_DATABASE_URL); R2 is an in-memory fake.
"""

import asyncio
import os
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta
from types import SimpleNamespace
from urllib.parse import urlsplit

import pytest
import pytest_asyncio
from fastapi import BackgroundTasks, HTTPException
from fastapi_users.db import SQLAlchemyUserDatabase
from sqlalchemy import select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from api.config import settings
from api.database import Base
from api.models import (
    Household,
    HouseholdMember,
    PublicRecipeLibraryAddRequest,
    Recipe,
    RecipeHouseholdsRequest,
    RecipePublicShare,
    RecipesDeleteRequest,
    RecipeSaveRequest,
    recipe_households_table,
)
from api.routes.households.leave import leave_household
from api.routes.public_recipes.add_to_library import add_public_recipe_to_library
from api.routes.recipes.delete import delete_recipe
from api.routes.recipes.delete_many import delete_recipes
from api.routes.recipes.remove_from_household import remove_recipe_from_household
from api.routes.recipes.set_households import set_recipe_households
from api.routes.recipes.update import update_recipe
from api.routes.users.delete_me import delete_me
from api.services import r2, thumbnail_cleanup
from api.users import User, UserManager

PUBLIC = "https://images.example"


class FakeBucket:
    def __init__(self) -> None:
        self.keys: set[str] = set()
        self.broken = False

    def delete_object(self, Bucket: str, Key: str) -> None:
        if self.broken:
            raise RuntimeError("storage down")
        self.keys.discard(Key)


class World:
    """Seeds rows and calls each route in its own session, as separate requests would."""

    def __init__(self, maker, bucket: FakeBucket) -> None:
        self.maker = maker
        self.bucket = bucket

    def photo(self) -> str:
        key = f"thumbnails/{uuid.uuid4()}/{uuid.uuid4()}.jpg"
        self.bucket.keys |= {key, r2.small_key(key)}
        return f"{PUBLIC}/{key}"

    def stored(self, url: str) -> bool:
        """True when the photo and its small variant both exist, False when both are gone."""
        key = url.removeprefix(f"{PUBLIC}/")
        present = {k in self.bucket.keys for k in (key, r2.small_key(key))}
        assert len(present) == 1, "the photo and its _sm file must live and die together"
        return present.pop()

    async def household(self, *users: uuid.UUID) -> uuid.UUID:
        household_id = uuid.uuid4()
        async with self.maker() as session:
            session.add(Household(id=household_id, name="Home", invite_code=uuid.uuid4().hex[:8]))
            await session.flush()
            for user_id in users:
                session.add(HouseholdMember(household_id=household_id, user_id=user_id, role="admin"))
                (await session.get(User, user_id)).active_household_id = household_id
            await session.commit()
        return household_id

    async def user(self) -> uuid.UUID:
        user_id = uuid.uuid4()
        async with self.maker() as session:
            session.add(User(id=user_id, email=f"{user_id}@example.com", hashed_password="x"))
            await session.commit()
        return user_id

    async def recipe(self, author: uuid.UUID | None, household: uuid.UUID, url: str) -> uuid.UUID:
        recipe_id = uuid.uuid4()
        async with self.maker() as session:
            session.add(Recipe(id=recipe_id, author_id=author, title="Soup", thumbnail_url=url, components=[]))
            await session.flush()
            await session.execute(recipe_households_table.insert().values(recipe_id=recipe_id, household_id=household))
            await session.commit()
        return recipe_id

    async def urls(self, *recipe_ids: uuid.UUID) -> list[str | None]:
        async with self.maker() as session:
            rows = (await session.execute(select(Recipe.id, Recipe.thumbnail_url).where(Recipe.id.in_(recipe_ids)))).all()
        found = dict(tuple(row) for row in rows)
        return [found[i] for i in recipe_ids if i in found]

    async def call(self, route, user_id: uuid.UUID, **kwargs):
        async with self.maker() as session:
            user = await session.get(User, user_id)
            try:
                return await route(user=user, session=session, **kwargs)
            finally:
                # Photo deletions are fire-and-forget tasks.
                await asyncio.gather(*(t for t in asyncio.all_tasks() if t is not asyncio.current_task()))

    async def delete(self, user_id, recipe_id) -> None:
        await self.call(delete_recipe, user_id, recipe_id=recipe_id, client_id=None)

    async def bulk_delete(self, user_id, *recipe_ids) -> None:
        await self.call(delete_recipes, user_id, body=RecipesDeleteRequest(recipe_ids=list(recipe_ids)), client_id=None)

    async def set_photo(self, user_id, household_id, recipe_id, url) -> None:
        body = RecipeSaveRequest(title="Soup", components=[], thumbnail_url=url)
        await self.call(update_recipe, user_id, recipe_id=recipe_id, body=body, client_id=None, household_id=household_id)

    async def leave(self, user_id, household_id) -> None:
        await self.call(leave_household, user_id, household_id=household_id, background_tasks=BackgroundTasks())

    async def unlink(self, user_id, household_id, recipe_id) -> None:
        await self.call(remove_recipe_from_household, user_id, recipe_id=recipe_id, household_id=household_id)

    async def set_no_households(self, user_id, household_id, recipe_id) -> None:
        with pytest.raises(HTTPException) as exc:  # the orphaned recipe no longer exists to return
            await self.call(
                set_recipe_households, user_id, recipe_id=recipe_id,
                body=RecipeHouseholdsRequest(household_ids=[]), background_tasks=BackgroundTasks(),
            )
        assert exc.value.status_code == 404

    async def delete_account(self, user_id) -> None:
        async def route(user, session):
            request = SimpleNamespace(headers={"authorization": "Bearer token"})
            manager = UserManager(SQLAlchemyUserDatabase(session, User))
            await delete_me(request, BackgroundTasks(), None, user, session, manager)

        await self.call(route, user_id)

    async def library_copy(self):
        """An original and the copy another user made with "Add to library"."""
        author, saver = await self.user(), await self.user()
        home, saver_home = await self.household(author), await self.household(saver)
        url, token = self.photo(), uuid.uuid4().hex
        original = await self.recipe(author, home, url)
        async with self.maker() as session:
            session.add(RecipePublicShare(recipe_id=original, token=token, expires_at=datetime.utcnow() + timedelta(days=1)))
            await session.commit()
        saved = await self.call(
            add_public_recipe_to_library, saver, token=token, body=PublicRecipeLibraryAddRequest(household_id=saver_home),
        )
        assert await self.urls(original, saved.id) == [url, url]
        return url, (author, home, original), (saver, saver_home, saved.id)

    async def left_household(self):
        """An original and the author-less copy kept by the household its author left."""
        author, member = await self.user(), await self.user()
        home = await self.household(author, member)
        url = self.photo()
        original = await self.recipe(author, home, url)
        await self.leave(author, home)
        async with self.maker() as session:
            copy_id = await session.scalar(
                select(recipe_households_table.c.recipe_id).where(recipe_households_table.c.household_id == home)
            )
        assert copy_id != original
        assert await self.urls(original, copy_id) == [url, url]
        assert self.stored(url)
        return url, author, original, member, home, copy_id


@pytest_asyncio.fixture
async def world(monkeypatch):
    database_url = os.getenv("CARROT_ISOLATED_TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("requires an isolated disposable Postgres database")
    parsed = urlsplit(database_url)
    assert parsed.hostname in {"localhost", "127.0.0.1"}
    assert parsed.port != 5432
    assert parsed.path.lstrip("/").startswith("carrot_extraction_v2_test_")

    bucket = FakeBucket()
    monkeypatch.setattr(r2, "_s3_client", lambda: bucket)
    for name, value in {
        "r2_endpoint_url": "https://r2.example", "r2_access_key_id": "key", "r2_bucket_name": "bucket", "r2_public_url": PUBLIC,
    }.items():
        monkeypatch.setattr(settings, name, value)

    engine = create_async_engine(database_url)
    try:
        async with engine.begin() as connection:
            await connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            await connection.run_sync(Base.metadata.create_all)
        yield World(async_sessionmaker(engine, expire_on_commit=False), bucket)
    finally:
        await engine.dispose()


@pytest.mark.asyncio
@pytest.mark.parametrize("bulk", [False, True], ids=["single", "bulk"])
@pytest.mark.parametrize("copy_first", [False, True], ids=["original-first", "copy-first"])
async def test_delete_keeps_photo_until_last_recipe_is_gone(world, bulk, copy_first) -> None:
    url, *recipes = await world.library_copy()
    (first_user, _, first), (last_user, _, last) = reversed(recipes) if copy_first else recipes
    delete = world.bulk_delete if bulk else world.delete

    await delete(first_user, first)
    assert await world.urls(first, last) == [url]
    assert world.stored(url)

    await delete(last_user, last)
    assert not world.stored(url)


@pytest.mark.asyncio
async def test_bulk_delete_of_every_recipe_sharing_a_photo_removes_it(world) -> None:
    author = await world.user()
    home = await world.household(author)
    shared, outside = world.photo(), world.photo()
    batch = [await world.recipe(author, home, url) for url in (shared, shared, outside)]
    await world.recipe(author, home, outside)  # not in the batch

    await world.bulk_delete(author, *batch)

    assert not world.stored(shared)
    assert world.stored(outside)


@pytest.mark.asyncio
@pytest.mark.parametrize("replace", [False, True], ids=["remove", "replace"])
@pytest.mark.parametrize("copy_first", [False, True], ids=["original-first", "copy-first"])
async def test_changing_photo_keeps_old_one_until_no_recipe_uses_it(world, replace, copy_first) -> None:
    url, *recipes = await world.library_copy()
    first, last = reversed(recipes) if copy_first else recipes
    new_urls = [world.photo() if replace else None for _ in range(2)]

    await world.set_photo(*first, new_urls[0])
    assert await world.urls(first[2], last[2]) == [new_urls[0], url]
    assert world.stored(url)

    await world.set_photo(*last, new_urls[1])
    assert not world.stored(url)
    assert all(world.stored(new) for new in new_urls if new)


@pytest.mark.asyncio
@pytest.mark.parametrize("copy_first", [False, True], ids=["original-first", "copy-first"])
async def test_household_wipe_keeps_photo_while_the_original_uses_it(world, copy_first) -> None:
    url, author, original, member, home, copy_id = await world.left_household()
    # The last member leaving wipes the household, and with it the author-less copy.
    steps = [lambda: world.delete(author, original), lambda: world.leave(member, home)]
    if copy_first:
        steps.reverse()

    await steps[0]()
    assert await world.urls(original, copy_id) == [url]
    assert world.stored(url)

    await steps[1]()
    assert await world.urls(original, copy_id) == []
    assert not world.stored(url)


@pytest.mark.asyncio
@pytest.mark.parametrize("via", ["remove", "set"])
@pytest.mark.parametrize("original_exists", [True, False])
async def test_unlinking_a_copy_from_its_household_respects_the_original(world, via, original_exists) -> None:
    url, author, original, member, home, copy_id = await world.left_household()
    if not original_exists:
        await world.delete(author, original)

    await (world.unlink if via == "remove" else world.set_no_households)(member, home, copy_id)

    assert await world.urls(copy_id) == []
    assert world.stored(url) is original_exists


@pytest.mark.asyncio
async def test_account_deletion_keeps_photo_for_the_household_copy(world) -> None:
    author, member = await world.user(), await world.user()
    home = await world.household(author, member)
    url = world.photo()
    original = await world.recipe(author, home, url)

    await world.delete_account(author)
    assert await world.urls(original) == []
    assert world.stored(url)

    await world.delete_account(member)
    assert not world.stored(url)


@pytest.mark.asyncio
@pytest.mark.parametrize("copy_first", [False, True], ids=["original-first", "copy-first"])
async def test_account_deletion_keeps_photo_for_a_library_copy(world, copy_first) -> None:
    url, *recipes = await world.library_copy()
    (first_user, _, first), (last_user, _, last) = reversed(recipes) if copy_first else recipes

    await world.delete_account(first_user)
    assert await world.urls(first, last) == [url]
    assert world.stored(url)

    await world.delete_account(last_user)
    assert await world.urls(first, last) == []
    assert not world.stored(url)


# ---- photos are deleted only after the commit ----------------------------------------------------


@contextmanager
def failing_commit(monkeypatch, nth: int = 1):
    """Make the nth commit send its changes and then fail, as a dropped connection would."""
    real, calls = AsyncSession.commit, 0

    async def commit(self):
        nonlocal calls
        calls += 1
        if calls != nth:
            return await real(self)
        await self.flush()
        raise OperationalError("COMMIT", {}, Exception("connection lost"))

    with monkeypatch.context() as patch:
        patch.setattr(AsyncSession, "commit", commit)
        yield
    assert calls >= nth, "the commit under test never ran"


# Each entry removes the only recipe using a photo: (route, the recipe has an author).
REMOVALS = {
    "leave": (lambda w, user, home, recipe: w.leave(user, home), False),
    "remove-from-household": (lambda w, user, home, recipe: w.unlink(user, home, recipe), False),
    "set-households": (lambda w, user, home, recipe: w.set_no_households(user, home, recipe), False),
    "delete": (lambda w, user, home, recipe: w.delete(user, recipe), True),
    "bulk-delete": (lambda w, user, home, recipe: w.bulk_delete(user, recipe), True),
    "remove-photo": (lambda w, user, home, recipe: w.set_photo(user, home, recipe, None), True),
}


@pytest.mark.asyncio
@pytest.mark.parametrize("name", REMOVALS)
async def test_failed_commit_keeps_recipe_and_photo_and_a_retry_removes_them(world, monkeypatch, name) -> None:
    remove, authored = REMOVALS[name]
    user = await world.user()
    home = await world.household(user)
    url = world.photo()
    recipe = await world.recipe(user if authored else None, home, url)

    with failing_commit(monkeypatch), pytest.raises(OperationalError):
        await remove(world, user, home, recipe)
    assert await world.urls(recipe) == [url]
    assert world.stored(url)

    await remove(world, user, home, recipe)
    assert url not in await world.urls(recipe)
    assert not world.stored(url)


@pytest.mark.asyncio
@pytest.mark.parametrize("nth", [1, 2], ids=["leaving-household", "deleting-user"])
async def test_failed_account_deletion_keeps_recipes_and_photos_and_can_be_retried(world, monkeypatch, nth) -> None:
    user = await world.user()
    home = await world.household(user)
    own_url, household_url = world.photo(), world.photo()
    own = await world.recipe(user, home, own_url)
    inherited = await world.recipe(None, home, household_url)  # wiped with the household by the first commit

    with failing_commit(monkeypatch, nth), pytest.raises(OperationalError):
        await world.delete_account(user)
    assert await world.urls(own) == [own_url]
    assert world.stored(own_url)
    assert await world.urls(inherited) == ([household_url] if nth == 1 else [])
    assert world.stored(household_url) is (nth == 1)

    await world.delete_account(user)
    assert await world.urls(own, inherited) == []
    assert not world.stored(own_url)
    assert not world.stored(household_url)


@pytest.mark.asyncio
async def test_failed_orphan_sweep_after_account_deletion_keeps_recipe_and_photo(world, monkeypatch) -> None:
    user = await world.user()
    home = await world.household(user)
    url = world.photo()
    recipe = await world.recipe(user, home, url)

    with failing_commit(monkeypatch, nth=3):  # the account itself is already gone, so the request succeeds
        await world.delete_account(user)

    assert await world.urls(recipe) == [url]
    assert world.stored(url)


@pytest.mark.asyncio
@pytest.mark.parametrize("name", REMOVALS)
@pytest.mark.parametrize("failure", ["storage", "reference-check"])
async def test_failed_photo_cleanup_does_not_fail_the_request(world, monkeypatch, name, failure) -> None:
    remove, authored = REMOVALS[name]
    user = await world.user()
    home = await world.household(user)
    url = world.photo()
    recipe = await world.recipe(user if authored else None, home, url)
    if failure == "storage":
        world.bucket.broken = True
    else:
        # A real SQL error, which would leave an unprotected transaction unusable.
        monkeypatch.setattr(thumbnail_cleanup, "exists", lambda: SimpleNamespace(where=lambda _: text("no_such_column")))

    await remove(world, user, home, recipe)

    assert url not in await world.urls(recipe)
    assert world.stored(url)


@pytest.mark.asyncio
async def test_simultaneous_deletes_of_both_recipes_remove_the_photo(world) -> None:
    url, (author, _, original), (saver, _, copy_id) = await world.library_copy()

    async with world.maker() as first, world.maker() as second:
        await asyncio.gather(
            delete_recipe(original, None, await first.get(User, author), first),
            delete_recipe(copy_id, None, await second.get(User, saver), second),
        )
        await asyncio.gather(*(t for t in asyncio.all_tasks() if t is not asyncio.current_task()))

    assert not world.stored(url)


@pytest.mark.asyncio
async def test_repeated_unlink_is_safe(world) -> None:
    url, _, original, member, home, copy_id = await world.left_household()

    await world.unlink(member, home, copy_id)
    with pytest.raises(HTTPException) as exc:
        await world.unlink(member, home, copy_id)

    assert exc.value.status_code == 404
    assert await world.urls(original) == [url]
    assert world.stored(url)
