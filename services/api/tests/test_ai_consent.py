"""AI consent (Google Gemini): the preference, the 403 on user-initiated AI requests, and the worker filters."""

import uuid
from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException, Response
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql
from starlette.requests import Request

from api import main, showcase, showcase_limits
from api.database import get_async_session
from api.models import (
    ImportFailureCode,
    ImportJobCreate,
    ImportJobKind,
    ImportJobStatus,
    RecipeSaveRequest,
    SaveComponent,
    UserPreferencesOut,
    UserPreferencesUpdate,
)
from api.routes.imports import enqueue_job as enqueue_module
from api.routes.imports import retry_job as retry_module
from api.routes.preferences import get as prefs_get
from api.routes.preferences import update as prefs_update
from api.routes.recipes import search as search_route
from api.routes.recipes import unit_preview as unit_preview_route
from api.routes.recipes import update as update_route
from api.routes.context import get_active_household_id
from api.services import ai_consent, allergen_rechecks, import_worker, taxonomy_backfill, variant_rebuild
from api.services.ai_consent import AI_CONSENT_HEADER, AI_CONSENT_REQUIRED
from api.users import SHOWCASE_EMAIL, UserManager, current_active_user, get_user_manager

_REAL_DECLINED = ai_consent.declined_recipe_ids
_REAL_USER_CONSENT = ai_consent.user_consent  # captured at import, before the conftest stub is installed
PROXY_PEER = ("172.18.0.1", 50000)
STRICT = {AI_CONSENT_HEADER: "required"}

# (stored consent, strict header sent) -> does the request pass
MATRIX = [
    (True, False, True), (True, True, True),
    (False, False, False), (False, True, False),
    (None, False, True), (None, True, False),
]
MATRIX_IDS = [f"{consent}-{'header' if strict else 'no_header'}" for consent, strict, _ in MATRIX]


@pytest.fixture(autouse=True)
def clear_overrides():
    yield
    main.app.dependency_overrides.clear()


@pytest.fixture
def consent(monkeypatch):
    """Sets the stored consent for every user."""

    def set_consent(value):
        monkeypatch.setattr(ai_consent, "user_consent", AsyncMock(return_value=value))

    return set_consent


def _request(strict: bool = False, ip: str = "203.0.113.7") -> Request:
    headers = [(b"x-forwarded-for", ip.encode())]
    if strict:
        headers.append((AI_CONSENT_HEADER.lower().encode(), b"required"))
    return Request({"type": "http", "headers": headers, "client": PROXY_PEER})


# ── The rule ─────────────────────────────────────────────────────────────────

@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
def test_is_allowed_truth_table(stored, strict, allowed):
    assert ai_consent.is_allowed(stored, explicit=strict) is allowed


@pytest.mark.parametrize(("value", "expected"), [("required", True), (" Required ", True), ("", False), ("optional", False)])
def test_header_value_is_parsed_case_insensitively(value, expected):
    request = SimpleNamespace(headers={AI_CONSENT_HEADER: value})

    assert ai_consent.requires_explicit_consent(request) is expected


def test_missing_header_or_request_is_not_strict():
    assert ai_consent.requires_explicit_consent(_request(strict=False)) is False
    assert ai_consent.requires_explicit_consent(None) is False
    assert ai_consent.requires_explicit_consent(SimpleNamespace()) is False


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
async def test_user_allows_ai_for_a_request(consent, stored, strict, allowed):
    consent(stored)

    assert await ai_consent.user_allows_ai(object(), uuid.uuid4(), _request(strict)) is allowed


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "allowed"), [(True, True), (False, False), (None, True)])
async def test_background_work_is_blocked_only_by_an_explicit_decline(consent, stored, allowed):
    consent(stored)

    assert await ai_consent.owner_allows_ai(object(), uuid.uuid4()) is allowed


@pytest.mark.asyncio
async def test_a_recipe_without_an_author_counts_as_allowed(monkeypatch):
    monkeypatch.setattr(ai_consent, "user_consent", _REAL_USER_CONSENT)  # the real lookup, not the conftest stub
    session = SimpleNamespace(scalar=AsyncMock(return_value=None))

    assert await ai_consent.owner_allows_ai(session, None) is True
    assert await ai_consent.recipe_owner_allows_ai(session, uuid.uuid4()) is True


@pytest.mark.asyncio
async def test_no_preferences_row_reads_as_not_asked():
    session = SimpleNamespace(scalar=AsyncMock(return_value=None))

    assert await _REAL_USER_CONSENT(session, uuid.uuid4()) is None


# ── Preference column ────────────────────────────────────────────────────────

def _prefs_session(prefs=None) -> MagicMock:
    session = MagicMock()
    session.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=prefs)))
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


async def _put(body: UserPreferencesUpdate, session: MagicMock):
    return await prefs_update.update_preferences(body=body, user=SimpleNamespace(id=uuid.uuid4()), session=session)


@pytest.fixture
def passthrough_validate(monkeypatch):
    monkeypatch.setattr(prefs_update.UserPreferencesOut, "model_validate", staticmethod(lambda prefs: prefs))


@pytest.mark.asyncio
@pytest.mark.parametrize("value", [True, False])
async def test_consent_is_stored_on_new_preferences(passthrough_validate, value):
    prefs = await _put(UserPreferencesUpdate(ai_consent=value), _prefs_session())

    assert prefs.ai_consent is value


@pytest.mark.asyncio
async def test_consent_defaults_to_null_and_survives_unrelated_updates(passthrough_validate):
    assert (await _put(UserPreferencesUpdate(language="en"), _prefs_session())).ai_consent is None

    existing = SimpleNamespace(ai_consent=True, language="en", week_start_day=1, auto_substitute=False,
                               personal_allergens=None, unit_system="metric", shopping_categories=[],
                               show_completed_shopping_items=False, analytics_consent=None)
    await _put(UserPreferencesUpdate(language="pl"), _prefs_session(existing))
    assert existing.ai_consent is True


@pytest.mark.asyncio
@pytest.mark.parametrize(("before", "after"), [(None, True), (None, False), (True, False), (False, True)])
async def test_consent_can_change_on_existing_preferences(passthrough_validate, before, after):
    existing = SimpleNamespace(ai_consent=before, language="en", week_start_day=1, auto_substitute=False,
                               personal_allergens=None, unit_system="metric", shopping_categories=[],
                               show_completed_shopping_items=False, analytics_consent=None)

    await _put(UserPreferencesUpdate(ai_consent=after), _prefs_session(existing))

    assert existing.ai_consent is after


@pytest.mark.asyncio
async def test_get_preferences_without_a_row_has_null_consent():
    session = MagicMock()
    session.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None)))

    out = await prefs_get.get_preferences(user=SimpleNamespace(id=uuid.uuid4()), session=session)

    assert out.ai_consent is None
    assert UserPreferencesOut(week_start_day=1).model_dump()["ai_consent"] is None


# ── Gated routes (403 before any work or quota) ──────────────────────────────

def _client(user) -> TestClient:
    class NoRowSession:
        async def scalar(self, _statement):
            return None

    main.app.dependency_overrides[current_active_user] = lambda: user
    main.app.dependency_overrides[get_async_session] = lambda: NoRowSession()
    main.app.dependency_overrides[get_active_household_id] = lambda: uuid.uuid4()
    return TestClient(main.app, client=PROXY_PEER)


REGULAR_USER = SimpleNamespace(id=uuid.uuid4(), email="someone@example.com", nickname="Someone")
SHOWCASE_USER = SimpleNamespace(id=uuid.uuid4(), email=SHOWCASE_EMAIL, nickname="Showcase")
JOB_ID = uuid.uuid4()
GATED_POSTS = {
    "retry": (f"/api/imports/jobs/{JOB_ID}/retry", None),
    "import_anyway": (f"/api/imports/jobs/{JOB_ID}/import-anyway", None),
    "captured_html": (
        f"/api/imports/jobs/{JOB_ID}/captured-html", {"html": "<html></html>", "final_url": "https://example.com/r"},
    ),
    "substitutes": (f"/api/recipes/{uuid.uuid4()}/substitutes", {"component": 0, "line": 0, "avoid": ["milk"]}),
    "linked_recipe": (f"/api/recipes/{uuid.uuid4()}/linked-recipes", {"url": "https://example.com/linked"}),
}


@pytest.mark.parametrize("endpoint", GATED_POSTS)
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
def test_gated_routes_return_403_unless_the_user_allows_ai(consent, endpoint, stored, strict, allowed):
    consent(stored)
    path, body = GATED_POSTS[endpoint]

    response = _client(REGULAR_USER).post(path, json=body, headers=STRICT if strict else {})

    if allowed:
        assert response.status_code == 404  # reached the handler; the job or recipe doesn't exist
    else:
        assert response.status_code == 403
        assert response.json() == {"detail": AI_CONSENT_REQUIRED}


@pytest.mark.parametrize("endpoint", ["retry", "import_anyway", "captured_html", "linked_recipe"])
def test_a_403_does_not_spend_showcase_import_quota(monkeypatch, consent, endpoint):
    consent(False)
    monkeypatch.setitem(showcase_limits.BUCKETS, showcase_limits.IMPORT_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(1, 60),), per_account=(showcase_limits.Limit(1, 60),),
    ))
    client = _client(SHOWCASE_USER)
    path, body = GATED_POSTS[endpoint]

    statuses = [client.post(path, json=body).status_code for _ in range(4)]

    assert statuses == [403, 403, 403, 403]


def test_a_403_does_not_spend_showcase_ai_quota(monkeypatch, consent):
    consent(False)
    monkeypatch.setitem(showcase_limits.BUCKETS, showcase_limits.AI_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(1, 60),), per_account=(showcase_limits.Limit(1, 60),),
    ))
    client = _client(SHOWCASE_USER)
    path, body = GATED_POSTS["substitutes"]

    assert [client.post(path, json=body).status_code for _ in range(3)] == [403, 403, 403]


# ── Enqueue ──────────────────────────────────────────────────────────────────

class EnqueueSession:
    def __init__(self):
        self.jobs_by_key = {}

    async def scalar(self, statement):
        if "count(" in str(statement):
            return 0
        return self.jobs_by_key.get(statement.compile().params.get("idempotency_key_1"))

    def add(self, job):
        job.id = uuid.uuid4()
        self.jobs_by_key[job.idempotency_key] = job

    async def flush(self):
        pass

    async def commit(self):
        pass


@pytest.fixture
def enqueue(monkeypatch):
    monkeypatch.setattr(enqueue_module, "_event_for_job", AsyncMock())
    monkeypatch.setattr(enqueue_module, "_job_out", lambda job, _name: job)
    monkeypatch.setattr(enqueue_module, "_creator_name", AsyncMock(return_value=None))
    session = EnqueueSession()

    async def call(key=None, user=REGULAR_USER, strict=False):
        body = ImportJobCreate(
            kind=ImportJobKind.URL, input={"url": "https://example.com/r"}, idempotency_key=key or uuid.uuid4(),
        )
        return await enqueue_module.enqueue_import_job(body, Response(), user, session, uuid.uuid4(), _request(strict))

    call.session = session
    return call


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
async def test_enqueue_is_gated(consent, enqueue, stored, strict, allowed):
    consent(stored)

    if allowed:
        assert (await enqueue(strict=strict)).status == ImportJobStatus.PENDING
        return
    with pytest.raises(HTTPException) as error:
        await enqueue(strict=strict)
    assert error.value.status_code == 403
    assert error.value.detail == AI_CONSENT_REQUIRED
    assert enqueue.session.jobs_by_key == {}


@pytest.mark.asyncio
async def test_replay_of_an_accepted_import_still_returns_its_job_after_declining(consent, enqueue):
    key = uuid.uuid4()
    consent(True)
    first = await enqueue(key)

    consent(False)
    replay = await enqueue(key)

    assert replay is first


@pytest.mark.asyncio
async def test_a_403_on_enqueue_does_not_consume_showcase_quota(monkeypatch, consent, enqueue):
    monkeypatch.setitem(showcase_limits.BUCKETS, showcase_limits.IMPORT_BUCKET, showcase_limits.BucketLimits(
        per_ip=(showcase_limits.Limit(1, 60),), per_account=(showcase_limits.Limit(1, 60),),
    ))
    consent(False)
    for _ in range(3):
        with pytest.raises(HTTPException) as error:
            await enqueue(user=SHOWCASE_USER)
        assert error.value.status_code == 403

    consent(True)
    assert (await enqueue(user=SHOWCASE_USER)).status == ImportJobStatus.PENDING


# ── Search ───────────────────────────────────────────────────────────────────

@pytest.fixture
def search(monkeypatch):
    monkeypatch.setattr(search_route.settings, "semantic_search_enabled", True)
    embed = AsyncMock(side_effect=RuntimeError("stop after the embedding call"))
    monkeypatch.setattr(search_route, "generate_embedding", embed)
    monkeypatch.setattr(search_route, "report_service_failure", lambda *_args, **_kwargs: None)

    async def call(strict):
        return await search_route.search_recipes(
            q="pasta", limit=None, user=SimpleNamespace(id=uuid.uuid4()), session=object(),
            household_id=uuid.uuid4(), request=_request(strict),
        )

    call.embed = embed
    return call


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
async def test_search_calls_gemini_only_when_allowed(consent, search, stored, strict, allowed):
    consent(stored)

    assert await search(strict) == []

    assert search.embed.await_count == (1 if allowed else 0)


# ── Unit preview and cup lookups ─────────────────────────────────────────────

async def _preview(strict: bool):
    body = unit_preview_route.UnitPreviewRequest(line="1 cup quinoa flour", resolve=True)
    user = SimpleNamespace(id=uuid.uuid4(), email="user@example.com")
    return await unit_preview_route.unit_preview(body, _request(strict), user, object())


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
async def test_unit_preview_resolves_with_the_ai_only_when_allowed(monkeypatch, consent, stored, strict, allowed):
    resolver = AsyncMock(return_value={})
    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", resolver)
    consent(stored)

    result = await _preview(strict)

    resolver.assert_awaited_once_with(["1 cup quinoa flour"], allow_llm=allowed)
    assert result.status == "failed"


@pytest.fixture
def save_environment(monkeypatch):
    async def noop(*_args, **_kwargs):
        pass

    monkeypatch.setattr(update_route, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(update_route, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(update_route, "queue_recipe_embedding", noop)
    monkeypatch.setattr(update_route, "sanitize_recipe", lambda _recipe: None)
    monkeypatch.setattr(update_route.broadcaster, "publish", noop)
    monkeypatch.setattr(update_route, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(update_route, "_build_recipe_out", lambda recipe, **_kwargs: recipe)
    scheduled = []
    monkeypatch.setattr(variant_rebuild, "schedule_cup_lookup", lambda *args: scheduled.append(args))
    return scheduled


class SaveSession:
    def __init__(self, recipe):
        self.recipe = recipe
        self.flush = AsyncMock()
        self.commit = AsyncMock()
        self.refresh = AsyncMock()

    async def execute(self, _statement):
        return SimpleNamespace(scalar_one_or_none=lambda: self.recipe)


def _stored_recipe():
    return SimpleNamespace(
        id=uuid.uuid4(), edit_version=1, nutrition_provenance={}, total_time_minutes=None, issue_codes=[],
        thumbnail_url=None, source_url=None, kcal_per_serving=None, protein_per_serving=None,
        fat_per_serving=None, carbs_per_serving=None, allergen_status="unknown", allergens_complete=False,
        components=[],
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "strict", "allowed"), MATRIX, ids=MATRIX_IDS)
async def test_a_save_schedules_the_cup_lookup_only_when_allowed(consent, save_environment, stored, strict, allowed):
    consent(stored)
    recipe = _stored_recipe()
    body = RecipeSaveRequest(title="Soup", components=[SaveComponent(
        name="", yield_note="", ingredients=["1 cup quinoa flour"], steps=[],
    )])
    user = SimpleNamespace(id=uuid.uuid4(), nickname="a", email="a@example.com", active_household_id=None)

    await update_route.update_recipe(recipe.id, body, None, user, SaveSession(recipe), uuid.uuid4(), _request(strict))

    assert len(save_environment) == (1 if allowed else 0)


# ── Import jobs ──────────────────────────────────────────────────────────────

def _running_job(**overrides):
    values = dict(
        id=uuid.uuid4(), user_id=uuid.uuid4(), household_id=uuid.uuid4(), parent_recipe_id=None, kind="url",
        status=ImportJobStatus.RUNNING, input={"url": "https://example.com/r", "captured_html": "<p>x</p>"},
        progress_step=None, failure_code=None, failure_stage=None, outcome=None, diagnostic_error=None,
        retry_count=0, next_attempt_at=None, updated_at=None, dismissed_at=None, duplicate_recipe_id=None,
    )
    return SimpleNamespace(**{**values, **overrides})


@pytest.fixture
def worker(monkeypatch):
    def make(job):
        session = SimpleNamespace(
            get=AsyncMock(return_value=job), scalar=AsyncMock(return_value=job), commit=AsyncMock(),
            expunge=lambda _job: None,
        )

        @asynccontextmanager
        async def maker():
            yield session

        monkeypatch.setattr(import_worker, "async_session_maker", maker)
        monkeypatch.setattr(import_worker, "_is_member", AsyncMock(return_value=True))
        monkeypatch.setattr(import_worker, "_event_for_job", AsyncMock())
        monkeypatch.setattr(import_worker, "finalize_parent_of_child", AsyncMock())
        monkeypatch.setattr(import_worker, "_find_duplicate_recipe_id", AsyncMock(return_value=None))
        monkeypatch.setattr(import_worker, "import_audience", AsyncMock(
            return_value=allergen_rechecks.ImportAudience(False, frozenset(), False),
        ))
        pipeline = AsyncMock(side_effect=RuntimeError("stop after the pipeline starts"))
        monkeypatch.setattr(import_worker, "_run_pipeline", pipeline)
        report = MagicMock()
        monkeypatch.setattr(import_worker, "report_recipe_import_failure", report)
        return SimpleNamespace(pipeline=pipeline, report=report)

    return make


@pytest.mark.asyncio
async def test_queued_job_of_a_user_who_declined_fails_without_calling_gemini(consent, worker):
    consent(False)
    job = _running_job()
    fakes = worker(job)

    await import_worker._process_job(job.id)

    fakes.pipeline.assert_not_awaited()
    assert job.status == ImportJobStatus.FAILED
    assert job.failure_code == ImportFailureCode.AI_CONSENT_REQUIRED == "ai_consent_required"
    assert job.next_attempt_at is None
    assert job.retry_count == 0  # a decline is not a retryable failure
    assert "captured_html" not in job.input
    fakes.report.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize("stored", [True, None])
async def test_queued_job_runs_when_the_user_agreed_or_was_never_asked(consent, worker, stored):
    consent(stored)
    job = _running_job()
    fakes = worker(job)

    await import_worker._process_job(job.id)

    fakes.pipeline.assert_awaited_once()
    assert job.failure_code != ImportFailureCode.AI_CONSENT_REQUIRED


@pytest.mark.asyncio
async def test_a_failed_consent_job_can_be_retried_after_agreeing(consent, monkeypatch):
    job = _running_job(status=ImportJobStatus.FAILED, failure_code=ImportFailureCode.AI_CONSENT_REQUIRED)
    monkeypatch.setattr(retry_module, "_action_job", AsyncMock(return_value=job))
    monkeypatch.setattr(retry_module, "_event_for_job", AsyncMock())
    monkeypatch.setattr(retry_module, "_creator_name", AsyncMock(return_value=None))
    monkeypatch.setattr(retry_module, "_job_out", lambda job, _name: job)

    retried = await retry_module.retry_import_job(job.id, SimpleNamespace(id=job.user_id), SimpleNamespace(commit=AsyncMock()))

    assert retried.status == ImportJobStatus.PENDING
    assert retried.failure_code is None


# ── Worker queries skip declined owners ──────────────────────────────────────

def _sql(statement) -> str:
    return " ".join(str(statement.compile(dialect=postgresql.dialect())).lower().split())


def _capture_claim(monkeypatch, module):
    seen = []

    async def scalar(statement):
        seen.append(statement)
        return None

    session = SimpleNamespace(scalar=scalar, commit=AsyncMock())

    @asynccontextmanager
    async def maker():
        yield session

    monkeypatch.setattr(module, "async_session_maker", maker)
    return seen


@pytest.mark.asyncio
async def test_embedding_claim_skips_declined_owners_with_a_correlated_not_exists(monkeypatch):
    seen = _capture_claim(monkeypatch, import_worker)

    assert await import_worker._claim_embedding_job() is None

    sql = _sql(seen[0])
    assert "not (exists (select * from recipes, user_preferences" in sql
    assert "user_preferences.user_id = recipes.author_id" in sql
    assert "recipes.id = recipe_embeddings.recipe_id" in sql
    assert "user_preferences.ai_consent is false" in sql
    assert "for update skip locked" in sql and " join " not in sql.split(" where ")[0]


@pytest.mark.asyncio
async def test_allergen_claim_skips_declined_owners_with_a_correlated_not_exists(monkeypatch):
    seen = _capture_claim(monkeypatch, allergen_rechecks)

    assert await allergen_rechecks._claim() is None

    sql = _sql(seen[0])
    assert "not (exists (select * from recipes, user_preferences" in sql
    assert "recipes.id = recipe_allergen_checks.recipe_id" in sql
    assert "user_preferences.ai_consent is false" in sql
    assert "for update skip locked" in sql


def test_taxonomy_backfill_skips_declined_authors():
    from sqlalchemy import select

    from api.models import Recipe

    sql = _sql(select(Recipe.id).where(*taxonomy_backfill.eligible_filter()))

    assert "not (exists (select * from user_preferences" in sql
    assert "user_preferences.user_id = recipes.author_id" in sql
    assert "user_preferences.ai_consent is false" in sql


@pytest.mark.asyncio
async def test_embedding_claimed_just_before_a_decline_is_parked_not_retried(consent, monkeypatch):
    consent(False)
    recipe = SimpleNamespace(id=uuid.uuid4(), author_id=uuid.uuid4())
    session = SimpleNamespace(scalar=AsyncMock(return_value=recipe))

    @asynccontextmanager
    async def maker():
        yield session

    park = AsyncMock()
    embed = AsyncMock()
    retry = AsyncMock()
    monkeypatch.setattr(import_worker, "async_session_maker", maker)
    monkeypatch.setattr(import_worker, "_park_embedding_job", park)
    monkeypatch.setattr(import_worker, "generate_embedding", embed)
    monkeypatch.setattr(import_worker, "_retry_embedding_job", retry)

    await import_worker._process_embedding_job_in_scope(recipe.id)

    park.assert_awaited_once_with(recipe.id)
    embed.assert_not_awaited()
    retry.assert_not_awaited()


@pytest.mark.asyncio
async def test_allergen_check_claimed_just_before_a_decline_is_parked_not_failed(consent, monkeypatch):
    consent(False)
    recipe = SimpleNamespace(id=uuid.uuid4(), author_id=uuid.uuid4(), components=[])
    session = SimpleNamespace(get=AsyncMock(return_value=recipe))

    @asynccontextmanager
    async def maker():
        yield session

    park = AsyncMock()
    analyse = AsyncMock()
    failure = AsyncMock()
    monkeypatch.setattr(allergen_rechecks, "async_session_maker", maker)
    monkeypatch.setattr(allergen_rechecks, "_park", park)
    monkeypatch.setattr(allergen_rechecks, "_analyse_stale_lines", analyse)
    monkeypatch.setattr(allergen_rechecks, "_record_failure", failure)

    await allergen_rechecks._process(recipe.id, 1)

    park.assert_awaited_once_with(recipe.id)
    analyse.assert_not_awaited()
    failure.assert_not_awaited()


def test_recipe_conditions_compile_without_an_outer_join():
    from api.models import RecipeEmbedding

    sql = _sql(ai_consent.recipe_owner_allows_ai_sql(RecipeEmbedding.recipe_id))

    assert sql.startswith("not (exists (select *")
    assert "join" not in sql


# ── Showcase ─────────────────────────────────────────────────────────────────

class RecordingSession:
    def __init__(self, fail: bool = False):
        self.statements = []
        self.fail = fail
        self.commit = AsyncMock()

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False

    async def execute(self, statement):
        if self.fail:
            raise RuntimeError("database is down")
        self.statements.append(statement)
        return SimpleNamespace(
            scalar_one_or_none=lambda: SimpleNamespace(id=SHOWCASE_USER.id, email=SHOWCASE_EMAIL),
            scalars=lambda: SimpleNamespace(first=lambda: None),
        )


def _patch_consent_session(monkeypatch, session):
    monkeypatch.setattr(ai_consent, "async_session_maker", lambda: session)


def _resets_consent(statement) -> bool:
    return "update user_preferences set ai_consent" in _sql(statement)


@pytest.mark.asyncio
async def test_on_after_login_resets_the_showcase_account_only(monkeypatch):
    session = RecordingSession()
    _patch_consent_session(monkeypatch, session)
    manager = UserManager(None)

    await manager.on_after_login(SimpleNamespace(id=uuid.uuid4(), email="someone@example.com"))
    assert session.statements == []

    await manager.on_after_login(SHOWCASE_USER)
    [statement] = session.statements
    assert _resets_consent(statement)
    assert statement.compile().params["ai_consent"] is None
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_a_failed_reset_does_not_break_login(monkeypatch):
    _patch_consent_session(monkeypatch, RecordingSession(fail=True))

    await UserManager(None).on_after_login(SHOWCASE_USER)  # does not raise


@pytest.mark.parametrize("login_path", ["/api/auth/jwt/login", "/api/auth/cookie/login"])
def test_both_login_transports_reset_the_showcase_consent(monkeypatch, login_path):
    session = RecordingSession()
    _patch_consent_session(monkeypatch, session)
    users = {SHOWCASE_EMAIL: SHOWCASE_USER, "someone@example.com": REGULAR_USER}

    class Manager(UserManager):
        async def authenticate(self, credentials):
            user = users[credentials.username]
            return SimpleNamespace(id=user.id, email=user.email, is_active=True, is_verified=True, token_version=0)

    async def manager():
        yield Manager(None)

    main.app.dependency_overrides[get_user_manager] = manager
    client = TestClient(main.app, client=PROXY_PEER)

    assert client.post(login_path, data={"username": "someone@example.com", "password": "x"}).status_code in (200, 204)
    assert session.statements == []

    assert client.post(login_path, data={"username": SHOWCASE_EMAIL, "password": "x"}).status_code in (200, 204)
    assert [_resets_consent(statement) for statement in session.statements] == [True]


@pytest.mark.asyncio
async def test_reset_showcase_account_clears_consent(monkeypatch):
    session = RecordingSession()
    session.add = MagicMock()
    session.flush = AsyncMock()
    monkeypatch.setattr(showcase, "async_session_maker", lambda: session)
    monkeypatch.setattr(showcase, "_load_fixture", lambda: {"recipes": [], "shopping_list_items": []})

    await showcase.reset_showcase_account()

    assert any(_resets_consent(statement) for statement in session.statements)
    session.commit.assert_awaited_once()


# ── Read-time status for held checks ─────────────────────────────────────────

def _out(status, recipe_id=None):
    return SimpleNamespace(id=recipe_id or uuid.uuid4(), allergen_status=status)


@pytest.mark.asyncio
async def test_a_held_checking_status_reads_as_uncertain_never_unknown(monkeypatch):
    held, other, done = _out("checking"), _out("checking"), _out("analyzed")
    declined = AsyncMock(return_value={held.id})
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", declined)

    await ai_consent.mask_recipes(object(), [held, other, done])

    assert (held.allergen_status, other.allergen_status, done.allergen_status) == ("uncertain", "checking", "analyzed")
    declined.assert_awaited_once()  # one batched query for the whole list
    assert set(declined.await_args.args[1]) == {held.id, other.id}


@pytest.mark.asyncio
@pytest.mark.parametrize("status", ["unknown", "uncertain", "analyzed", "safe"])
async def test_no_query_when_nothing_is_checking(monkeypatch, status):
    declined = AsyncMock(return_value=set())
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", declined)

    await ai_consent.mask_recipes(object(), [_out(status), _out(status)])

    declined.assert_not_awaited()


@pytest.mark.asyncio
async def test_mask_entries_covers_embedded_recipes_and_text_entries(monkeypatch):
    recipe = _out("checking")
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", AsyncMock(return_value={recipe.id}))
    entries = [SimpleNamespace(recipe=recipe), SimpleNamespace(recipe=None)]

    await ai_consent.mask_entries(object(), entries)

    assert recipe.allergen_status == "uncertain"


@pytest.mark.asyncio
@pytest.mark.parametrize(("stored", "declined", "expected"), [
    ("checking", True, "uncertain"), ("checking", False, "checking"), (None, False, "unknown"), ("analyzed", True, "analyzed"),
])
async def test_public_share_status(monkeypatch, stored, declined, expected):
    recipe = SimpleNamespace(id=uuid.uuid4(), allergen_status=stored)
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", AsyncMock(return_value={recipe.id} if declined else set()))

    assert await ai_consent.display_allergen_status(object(), recipe) == expected


@pytest.mark.asyncio
async def test_the_declined_query_is_one_join_on_the_author():
    captured = []

    class Session:
        async def scalars(self, statement):
            captured.append(statement)
            return SimpleNamespace(all=lambda: [])

    await _REAL_DECLINED(Session(), [uuid.uuid4(), uuid.uuid4()])

    sql = _sql(captured[0])
    assert "join user_preferences on user_preferences.user_id = recipes.author_id" in sql
    assert "user_preferences.ai_consent is false" in sql and "recipes.id in" in sql


@pytest.mark.asyncio
async def test_household_recheck_status_leaves_held_pending_checks_out(monkeypatch):
    captured = []

    class Session:
        async def execute(self, statement):
            captured.append(statement)
            return SimpleNamespace(all=lambda: [("pending", 1), ("succeeded", 2)])

    status = await allergen_rechecks.household_recheck_status(Session(), uuid.uuid4())

    sql = _sql(captured[0])
    assert "recipe_allergen_checks.status != " in sql
    assert "not (exists (select * from recipes, user_preferences" in sql
    assert "user_preferences.ai_consent is false" in sql
    assert status["pending"] == 1 and status["done"] is False


@pytest.mark.asyncio
async def test_consent_change_republishes_checking_recipes(monkeypatch):
    published = AsyncMock()
    monkeypatch.setattr(prefs_update, "publish_checking_recipes_changed", published)
    existing = SimpleNamespace(ai_consent=False, language="en", week_start_day=1, auto_substitute=False,
                               personal_allergens=None, unit_system="metric", shopping_categories=[],
                               show_completed_shopping_items=False, analytics_consent=None)
    monkeypatch.setattr(prefs_update.UserPreferencesOut, "model_validate", staticmethod(lambda prefs: prefs))

    await _put(UserPreferencesUpdate(ai_consent=False), _prefs_session(existing))
    published.assert_not_awaited()  # unchanged value, nothing to refresh

    await _put(UserPreferencesUpdate(ai_consent=True), _prefs_session(existing))
    published.assert_awaited_once()


@pytest.mark.asyncio
async def test_list_and_detail_routes_return_the_masked_status(monkeypatch):
    held = _out("checking")
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", AsyncMock(return_value={held.id}))

    assert (await ai_consent.mask_recipe(object(), held)).allergen_status == "uncertain"
