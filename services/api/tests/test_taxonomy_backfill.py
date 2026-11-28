import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.dialects import postgresql

import api.users  # noqa: F401  registers User so Recipe relationships resolve
from api.models import Recipe
from api.services import taxonomy_backfill as backfill
from api.taxonomy import RecipeTaxonomy


def _recipe(**overrides) -> Recipe:
    values = dict(
        id=uuid.uuid4(), title="Pad thai", components=[{"ingredients": ["noodles"], "steps": ["Fry"]}],
        total_time_minutes=20, taxonomy_version=0, taxonomy_user_edited=False, taxonomy_backfill_attempts=0,
        dish_type=None, meal=[], diet=[], protein=[], carb=[], cuisine=[], method=[],
    )
    values.update(overrides)
    return Recipe(**values)


def test_merge_keeps_groups_that_already_have_values() -> None:
    current = RecipeTaxonomy(dish_type="soup", protein=["chicken"], cuisine=["italian"])
    proposed = RecipeTaxonomy(dish_type="main", protein=["beef"], carb=["rice"], cuisine=["french"], method=["baked"])

    merged = backfill.merge_taxonomy(current, proposed, [])

    assert merged.dish_type == "soup"
    assert merged.protein == ["chicken"]
    assert merged.cuisine == ["italian"]
    assert merged.carb == ["rice"]
    assert merged.method == ["baked"]


def test_merge_fills_only_empty_groups_and_normalizes() -> None:
    merged = backfill.merge_taxonomy(RecipeTaxonomy(), RecipeTaxonomy(diet=["vegan"], dish_type="breakfast"), [])

    assert merged.diet == ["vegetarian", "vegan", "dairy-free"]
    assert merged.meal == ["breakfast"]


@pytest.mark.parametrize("proposed,expected", [
    (["thai", "italian"], ["thai"]),
    (["indian", "korean"], ["indian", "korean"]),
    (["mexican"], []),
    (["greek"], []),
])
def test_asian_hint_constrains_cuisine(proposed, expected) -> None:
    merged = backfill.merge_taxonomy(RecipeTaxonomy(), RecipeTaxonomy(cuisine=proposed), ["Asian"])

    assert merged.cuisine == expected


@pytest.mark.parametrize("proposed,expected", [
    (["greek", "thai"], ["greek"]),
    (["middle-eastern"], ["middle-eastern"]),
    (["mexican", "japanese"], []),
])
def test_mediterranean_hint_constrains_cuisine(proposed, expected) -> None:
    merged = backfill.merge_taxonomy(RecipeTaxonomy(), RecipeTaxonomy(cuisine=proposed), ["mediterranean"])

    assert merged.cuisine == expected


def test_existing_cuisine_wins_over_legacy_hint() -> None:
    merged = backfill.merge_taxonomy(
        RecipeTaxonomy(cuisine=["french"]), RecipeTaxonomy(cuisine=["thai"]), ["asian"],
    )

    assert merged.cuisine == ["french"]


def test_classification_payload_includes_cuisine_hint_and_trimmed_steps() -> None:
    recipe = _recipe(components=[{"ingredients": ["rice"], "steps": ["x" * 5000]}])

    payload = backfill.build_classification_payload(recipe, {"asian", "dinner"})

    assert payload["cuisine_hint"]["pick_from"] == ["chinese", "indian", "japanese", "korean", "thai", "vietnamese", "other"]
    assert payload["ingredients"] == ["rice"]
    assert len(payload["steps"]) == backfill.STEP_TEXT_LIMIT
    assert payload["current_taxonomy"]["dish_type"] is None


def test_classification_payload_omits_cuisine_hint_without_broad_legacy_cuisine() -> None:
    payload = backfill.build_classification_payload(_recipe(components=[]), {"dinner", "italian"})

    assert "cuisine_hint" not in payload


class FakeSession:
    def __init__(self, candidates: list[Recipe], claimed: set[uuid.UUID] | None = None, remaining: int = 0):
        self.candidates = candidates
        self.claimed = claimed
        self.remaining = remaining
        self.selects: list[str] = []
        self.updates: list = []
        self.commits = 0

    def expunge_all(self):
        pass

    async def commit(self):
        self.commits += 1

    async def scalars(self, statement):
        sql = str(statement.compile(dialect=postgresql.dialect()))
        self.selects.append(sql)
        if "FOR UPDATE SKIP LOCKED" in sql:
            ids = [recipe.id for recipe in self.candidates] if self.claimed is None else list(self.claimed)
            return SimpleNamespace(all=lambda: ids)
        return SimpleNamespace(all=lambda: self.candidates)

    async def scalar(self, statement):
        return self.remaining if "count(" in str(statement) else False

    async def execute(self, statement, params=None):
        self.updates.append(statement)
        return SimpleNamespace()


def _classifier(taxonomy: RecipeTaxonomy | Exception):
    async def classify(_payload):
        if isinstance(taxonomy, Exception):
            raise taxonomy
        return taxonomy

    return classify


@pytest.mark.asyncio
async def test_batch_selection_skips_exhausted_and_user_edited_recipes() -> None:
    session = FakeSession([])

    await backfill.backfill_batch(session, 10, classify=_classifier(RecipeTaxonomy()))

    sql = session.selects[0]
    assert "taxonomy_version = " in sql
    assert "taxonomy_user_edited IS false" in sql
    assert "taxonomy_backfill_attempts < " in sql


@pytest.mark.asyncio
async def test_batch_writes_merged_taxonomy_with_version_one(monkeypatch) -> None:
    recipe = _recipe(cuisine=["french"])
    session = FakeSession([recipe], remaining=4)

    result = await backfill.backfill_batch(
        session, 10, classify=_classifier(RecipeTaxonomy(dish_type="main", cuisine=["thai"], protein=["tofu-tempeh"])),
    )

    assert (result.processed, result.failed, result.remaining) == (1, 0, 4)
    assert result.proposals[recipe.id].cuisine == ["french"]
    assert result.proposals[recipe.id].dish_type == "main"
    assert session.commits >= 2
    written = str(session.updates[0].compile(dialect=postgresql.dialect()))
    assert "taxonomy_version" in written


@pytest.mark.asyncio
async def test_claim_uses_skip_locked_and_rechecks_user_edit() -> None:
    session = FakeSession([_recipe()])

    await backfill.backfill_batch(session, 10, classify=_classifier(RecipeTaxonomy(dish_type="main")))

    claim_sql = next(sql for sql in session.selects if "FOR UPDATE SKIP LOCKED" in sql)
    assert "taxonomy_user_edited IS false" in claim_sql
    assert "taxonomy_version = " in claim_sql


@pytest.mark.asyncio
async def test_recipe_edited_mid_batch_is_not_overwritten() -> None:
    edited = _recipe()
    untouched = _recipe()
    session = FakeSession([edited, untouched], claimed={untouched.id})

    result = await backfill.backfill_batch(session, 10, classify=_classifier(RecipeTaxonomy(dish_type="main")))

    assert result.processed == 1
    assert len(session.updates) == 1


@pytest.mark.asyncio
async def test_second_runner_that_loses_the_claim_writes_nothing() -> None:
    session = FakeSession([_recipe(), _recipe()], claimed=set())

    result = await backfill.backfill_batch(session, 10, classify=_classifier(RecipeTaxonomy(dish_type="main")))

    assert result.processed == 0
    assert session.updates == []


@pytest.mark.asyncio
async def test_failed_recipe_gets_an_attempt_and_stays_at_version_zero() -> None:
    session = FakeSession([_recipe()], remaining=1)

    result = await backfill.backfill_batch(session, 10, classify=_classifier(RuntimeError("boom")))

    assert (result.processed, result.failed) == (0, 1)
    sql = str(session.updates[0].compile(dialect=postgresql.dialect()))
    assert "taxonomy_backfill_attempts=(recipes.taxonomy_backfill_attempts + " in sql
    assert "taxonomy_version" not in sql


@pytest.mark.asyncio
async def test_dry_run_writes_nothing() -> None:
    session = FakeSession([_recipe()])

    result = await backfill.backfill_batch(
        session, 10, classify=_classifier(RecipeTaxonomy(dish_type="main")), dry_run=True,
    )

    assert result.processed == 1
    assert session.updates == []


class FakeSessionMaker:
    def __init__(self, session):
        self.session = session

    def __call__(self):
        return self

    async def __aenter__(self):
        return self.session

    async def __aexit__(self, *_exc):
        return False


@pytest.mark.asyncio
async def test_loop_idles_while_legacy_tags_table_exists(monkeypatch) -> None:
    batch = AsyncMock()
    monkeypatch.setattr(backfill, "legacy_tags_pending", AsyncMock(return_value=True))
    monkeypatch.setattr(backfill, "backfill_batch", batch)

    delay, drained = await backfill.backfill_tick(session_maker=FakeSessionMaker(object()))

    assert delay == backfill.MIGRATION_WAIT_SECONDS
    assert drained is False
    batch.assert_not_awaited()


@pytest.mark.asyncio
async def test_loop_yields_while_import_jobs_are_active(monkeypatch) -> None:
    batch = AsyncMock()
    monkeypatch.setattr(backfill, "legacy_tags_pending", AsyncMock(return_value=False))
    monkeypatch.setattr(backfill, "_import_jobs_active", AsyncMock(return_value=True))
    monkeypatch.setattr(backfill, "backfill_batch", batch)

    delay, _ = await backfill.backfill_tick(session_maker=FakeSessionMaker(object()))

    assert delay == backfill.BATCH_SLEEP_SECONDS
    batch.assert_not_awaited()


@pytest.mark.asyncio
async def test_import_activity_query_covers_queued_and_running_jobs() -> None:
    captured = {}

    async def scalar(statement):
        captured["sql"] = str(statement.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}))

    await backfill._import_jobs_active(SimpleNamespace(scalar=scalar))

    assert "'pending'" in captured["sql"]
    assert "'running'" in captured["sql"]


@pytest.mark.asyncio
@pytest.mark.parametrize("result,expected_delay,expected_drained", [
    (backfill.BackfillResult(10, 5, 0), backfill.BATCH_SLEEP_SECONDS, False),
    (backfill.BackfillResult(3, 0, 0), backfill.DRAINED_RECHECK_SECONDS, True),
    (backfill.BackfillResult(0, 7, 10), backfill.ALL_FAILED_BACKOFF_SECONDS, False),
])
async def test_loop_delays_follow_batch_outcome(monkeypatch, result, expected_delay, expected_drained) -> None:
    monkeypatch.setattr(backfill, "legacy_tags_pending", AsyncMock(return_value=False))
    monkeypatch.setattr(backfill, "_import_jobs_active", AsyncMock(return_value=False))
    monkeypatch.setattr(backfill, "backfill_batch", AsyncMock(return_value=result))

    delay, drained = await backfill.backfill_tick(session_maker=FakeSessionMaker(object()))

    assert (delay, drained) == (expected_delay, expected_drained)


@pytest.mark.asyncio
async def test_loop_does_nothing_when_disabled(monkeypatch) -> None:
    tick = AsyncMock()
    monkeypatch.setattr(backfill.settings, "taxonomy_backfill_enabled", False)
    monkeypatch.setattr(backfill, "backfill_tick", tick)

    await backfill.run_taxonomy_backfill()

    tick.assert_not_awaited()


@pytest.mark.asyncio
async def test_backfill_guards_allergy_diets_against_ingredients() -> None:
    recipe = _recipe(components=[{"ingredients": ["chicken", "soy sauce", "parmesan"], "steps": []}])
    session = FakeSession([recipe], remaining=1)

    result = await backfill.backfill_batch(
        session, 10, classify=_classifier(RecipeTaxonomy(diet=["gluten-free", "dairy-free", "high-protein"])),
    )

    assert result.proposals[recipe.id].diet == ["high-protein"]
