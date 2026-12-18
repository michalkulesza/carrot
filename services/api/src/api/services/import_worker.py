from __future__ import annotations

import asyncio
import base64
import functools
import logging
import uuid
from datetime import datetime, timedelta

import httpx
import sentry_sdk
from pydantic import ValidationError
from sqlalchemy import or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import async_session_maker
from api.models import (
    HouseholdMember,
    ImportFailureCode,
    ImportJob,
    ImportJobEvent,
    ImportJobKind,
    ImportJobStatus,
    ImportMetadata,
    ImportProgressStep,
    ImportResult,
    Recipe,
    RecipeSourceEvidence,
    RecipeEmbedding,
    EmbeddingStatus,
    UserPreferences,
    import_progress_sequence,
    recipe_households_table,
)
from api.services.import_jobs import _event_for_job
from api.services.recipe_queries import _link_recipe_to_household
from api.services import ai_consent
from api.services import analytics as analytics_svc
from api.services import push as push_svc
from api.services import r2 as r2_svc
from api.services.image_fetch import ImageFetchError, fetch_image
from api.services.embeddings import queue_recipe_embedding
from api.services.allergen_rechecks import (
    ImportAudience,
    import_audience,
    recover_running_jobs,
    settle_allergen_status,
    worker_loop as allergen_recheck_worker_loop,
)
from api.services.allergen_substitutes import apply_auto_substitutes
from api.services.embeddings import _vector_literal, build_embedding_document, embedding_document_hash, generate_embedding
from api.services.live_activity import live_activity_loop
from api.services.health_probe import run_health_probe
from api.services.taxonomy_backfill import run_taxonomy_backfill
from api.services.monitoring import apply_job_identity, job_sentry_scope, report_recipe_import_failure, report_missing_critical_fields, report_service_failure
from api.services.extraction_v2.contracts import FailedOutcome, FailureReason
from api.services.extraction_v2.production import (
    acquire_and_extract_url, extract_captured_html, extract_image_transcript, extract_pasted_text,
)
from api.services.linked_recipes import (
    attach_child_to_parent,
    existing_linked_ids,
    NON_RECIPE_FAILURE_CODES,
    finalize_overdue_parents,
    mark_link_external,
    with_link_kinds,
    without_self_links,
    finalize_parent_of_child,
    set_linked_recipe_ids,
    spawn_linked_imports,
)
from api.services.recipe_components import serialize_components
from api.services.cup_variants import apply_cup_conversions
from api.services.recipe_reextraction import apply_extraction
from api.services.source_urls import duplicate_lookup_host, normalize_source_url
from api.taxonomy import normalize_taxonomy
from api.services.text_sanitizing import sanitize_recipe
from api.services import gemini as gemini_svc

log = logging.getLogger(__name__)
_POLL_INTERVAL_SECONDS = 2
_MAX_IMPORT_RETRIES = 3
_IMPORT_RETRY_DELAY_SECONDS = 30
_AWAITING_CHILDREN_SWEEP_SECONDS = 60
_MAX_IMAGE_BYTES = 8 * 1024 * 1024
_MAX_TRANSCRIPT_CHARS = 20_000
_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"}


class ImportPipelineFailure(Exception):
    def __init__(
        self, code: str, stage: str = "unknown", residential: tuple[str, str] | None = None,
        summary: dict | None = None,
    ) -> None:
        super().__init__(code)
        self.code = code
        self.stage = stage
        self.summary = summary or {}
        self.residential = residential  # (step, outcome) of the last residential egress attempt


_RESIDENTIAL_STEP_BY_STATUS = {"residential_rendered": "render", "residential_raw_fallback": "raw"}


def _residential_attempt(outcome: FailedOutcome) -> tuple[str, str] | None:
    """Last residential egress (step, outcome) recorded on a failed outcome, if the fallback ran."""
    for event in outcome.trace:
        status = event.event.removeprefix("html_")
        if status in _RESIDENTIAL_STEP_BY_STATUS:  # residential fetch worked, extraction failed later
            return _RESIDENTIAL_STEP_BY_STATUS[status], "ok"
        if event.event in {"residential_blocked", "residential_unavailable"} and event.detail and ":" in event.detail:
            step, _, result = event.detail.partition(":")
            return step, result
    return None


def _failure_summary(outcome: FailedOutcome) -> dict:
    return {"trace": [f"{event.stage.value}:{event.event}" for event in outcome.trace]}


def _record_residential(job: ImportJob, attempt: tuple[str, str] | None) -> None:
    if attempt is not None:
        job.residential_step, job.residential_outcome = attempt[0][:16], attempt[1][:32]


async def _enrich_v2(extracted, audience: ImportAudience, usage: gemini_svc.UsageTracker):
    try:
        recipe = await gemini_svc.enrich_v2_recipe(extracted, audience.avoids_anything, usage)
        if audience.auto_substitute:
            await apply_auto_substitutes(recipe, audience.active_allergens)
        return recipe
    except TimeoutError:
        raise ImportPipelineFailure(FailureReason.MODEL_TIMEOUT.value.lower(), "enrichment") from None
    except ValidationError:
        raise ImportPipelineFailure(FailureReason.INVALID_MODEL_RESPONSE.value.lower(), "enrichment") from None
    except Exception as error:
        message = str(error).lower()
        if "429" in message or "resource_exhausted" in message or "rate limit" in message:
            reason = FailureReason.MODEL_RATE_LIMITED.value.lower()
        elif "503" in message or "unavailable" in message or "timeout" in message:
            reason = FailureReason.UNKNOWN_ERROR.value.lower()
        else:
            reason = FailureReason.INVALID_MODEL_RESPONSE.value.lower()
        raise ImportPipelineFailure(reason, "enrichment") from None


def _auto_substituted_count(components: list[dict]) -> int:
    return sum(
        bool(flag and flag.get("substitute_applied"))
        for component in components for flag in component.get("ingredient_flags") or []
    )


def _normalize_ingredient_punctuation(value: str) -> str:
    normalized = ""
    index = 0

    while index < len(value):
        if value.startswith("(,", index):
            depth = 1
            content_start = index + 2
            cursor = content_start

            while cursor < len(value) and depth > 0:
                if value[cursor] == "(":
                    depth += 1
                elif value[cursor] == ")":
                    depth -= 1
                cursor += 1

            if depth == 0:
                content = value[content_start:cursor - 1].strip()
                normalized = normalized.rstrip() + f", {content}"
                index = cursor
                continue

        normalized += value[index]
        index += 1

    return normalized


async def _archive_thumbnail(recipe: Recipe) -> None:
    thumbnail_url = recipe.thumbnail_url
    is_r2_url = bool(
        settings.r2_public_url
        and thumbnail_url
        and thumbnail_url.startswith(settings.r2_public_url)
    )
    if not thumbnail_url or not settings.r2_configured or is_r2_url:
        return

    try:
        response = await fetch_image(thumbnail_url)
        archived_url = await asyncio.to_thread(r2_svc.upload_image, response.content, str(recipe.id))
        recipe.thumbnail_url = archived_url
    except Exception as error:
        # Social CDN URLs are signed and expire; clients render a placeholder for a missing thumbnail.
        recipe.thumbnail_url = None
        reason = str(error) if isinstance(error, ImageFetchError) else type(error).__name__
        log.warning("Thumbnail R2 upload failed for recipe %s: %s", recipe.id, reason)
        report_service_failure("thumbnail_archive", error=error)


async def _save_recipe(session, job: ImportJob, result: ImportResult) -> Recipe:
    recipe_data = result.recipe
    if recipe_data is None:
        raise ValueError("no recipe to save")
    preferences = await session.get(UserPreferences, job.user_id)
    auto_substitute = bool(preferences and preferences.auto_substitute)
    metadata = result.metadata
    await apply_cup_conversions(recipe_data, metadata.source_url)
    components = with_link_kinds(
        without_self_links(serialize_components(recipe_data, auto_substitute, metadata.source_url), metadata.source_url), metadata.source_url,
    )
    for component in components:
        for field in ("ingredients", "shopping_list_ingredients", "metric_ingredients", "imperial_ingredients"):
            component[field] = [_normalize_ingredient_punctuation(value) for value in component[field]]
    recipe = Recipe(
        author_id=job.user_id,
        title=recipe_data.title or "Imported Recipe",
        source_title=recipe_data.source_title or recipe_data.title,
        servings=recipe_data.servings,
        total_time_minutes=recipe_data.total_time_minutes,
        kcal_per_serving=recipe_data.kcal_per_serving,
        protein_per_serving=recipe_data.protein_per_serving,
        fat_per_serving=recipe_data.fat_per_serving,
        carbs_per_serving=recipe_data.carbs_per_serving,
        thumbnail_url=metadata.thumbnail_url,
        creator_handle=metadata.creator_handle,
        source_url=metadata.source_url,
        components=components,
        issue_codes=result.issue_codes,
        nutrition_provenance=recipe_data.nutrition_provenance,
        nutrition_status=recipe_data.nutrition_status,
        total_time_provenance=recipe_data.total_time_provenance,
        allergen_status=recipe_data.allergen_status,
        overview=recipe_data.overview,
        source_notes=recipe_data.source_notes,
        title_evidence=recipe_data.title_evidence,
        taxonomy_version=1,
    )
    recipe.set_taxonomy(normalize_taxonomy(recipe_data.taxonomy))
    sanitize_recipe(recipe)
    session.add(recipe)
    await session.flush()
    if result.evidence:
        session.add(RecipeSourceEvidence(
            recipe_id=recipe.id, schema_version=1,
            evidence=result.evidence[:12], trace=result.trace[:200], capture=result.source_capture,
        ))
    await _archive_thumbnail(recipe)
    if job.household_id is not None:
        await _link_recipe_to_household(session, recipe.id, job.household_id)
    await settle_allergen_status(session, recipe)
    await queue_recipe_embedding(session, recipe)
    return recipe


async def _replace_recipe(session, job: ImportJob, result: ImportResult) -> Recipe | None:
    try:
        recipe_id = uuid.UUID(str(job.input.get("replaces_recipe_id")))
    except ValueError:
        return None
    in_household = job.household_id is not None and await session.scalar(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.recipe_id == recipe_id,
            recipe_households_table.c.household_id == job.household_id,
        )
    )
    recipe = await session.get(Recipe, recipe_id, with_for_update=True)
    if recipe is None or not (in_household or recipe.author_id == job.user_id):  # author's personal library counts
        return None
    preferences = await session.get(UserPreferences, job.user_id)
    previous_links = existing_linked_ids(recipe.components or [])
    if result.recipe is not None:
        await apply_cup_conversions(result.recipe, result.metadata.source_url or recipe.source_url)
    apply_extraction(recipe, result, bool(preferences and preferences.auto_substitute))
    recipe.components, _ = set_linked_recipe_ids(recipe.components, previous_links)
    await settle_allergen_status(session, recipe)
    await session.merge(RecipeSourceEvidence(
        recipe_id=recipe.id, schema_version=1, evidence=result.evidence[:12],
        trace=result.trace[:200], capture=result.source_capture,
    ))
    await _archive_thumbnail(recipe)
    await queue_recipe_embedding(session, recipe)
    return recipe


def _without_captured_html(job_input: dict) -> dict:
    return {key: value for key, value in job_input.items() if key not in ("captured_html", "captured_final_url", "shared_by_user")}


async def _claim_job() -> uuid.UUID | None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        job = await session.scalar(
            select(ImportJob)
            .where(ImportJob.status == ImportJobStatus.PENDING, ImportJob.next_attempt_at <= now)
            .order_by(ImportJob.next_attempt_at, ImportJob.created_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if job is None:
            return None
        job.status = ImportJobStatus.RUNNING
        job.progress_step = import_progress_sequence(job.kind, job.status)[0]
        job.started_at = job.started_at or now
        job.updated_at = now
        await _event_for_job(session, job, "import_job.running")
        await session.commit()
        return job.id


async def _set_progress_step(job_id: uuid.UUID, step: ImportProgressStep) -> None:
    try:
        async with async_session_maker() as session:
            job = await session.scalar(select(ImportJob).where(ImportJob.id == job_id).with_for_update())
            if job is None or job.status != ImportJobStatus.RUNNING or job.progress_step == step:
                return
            job.progress_step = step
            job.updated_at = datetime.utcnow()
            await _event_for_job(session, job, "import_job.running")
            await session.commit()
    except Exception as error:
        log.warning("Could not record progress step %s for job %s (%s)", step, job_id, type(error).__name__)


async def _is_member(session, job: ImportJob) -> bool:
    if job.household_id is None:
        parent = await session.get(Recipe, job.parent_recipe_id) if job.parent_recipe_id is not None else None
        return parent is not None and parent.author_id == job.user_id
    return await session.get(HouseholdMember, {"household_id": job.household_id, "user_id": job.user_id}) is not None


def _checks_for_duplicate(job: ImportJob) -> bool:
    return (
        job.kind == ImportJobKind.URL
        and job.parent_recipe_id is None
        and not job.input.get("replaces_recipe_id")
        and not job.input.get("allow_duplicate")
        and bool(job.input.get("url"))
    )


async def _find_duplicate_recipe_id(session, job: ImportJob) -> uuid.UUID | None:
    url = job.input["url"]
    host = duplicate_lookup_host(url)
    if not host:
        return None
    query = select(Recipe.id, Recipe.source_url).where(Recipe.source_url.icontains(host, autoescape=True))
    if job.household_id is not None:
        query = query.join(recipe_households_table, recipe_households_table.c.recipe_id == Recipe.id).where(
            recipe_households_table.c.household_id == job.household_id
        )
    else:
        query = query.where(Recipe.author_id == job.user_id)
    target = normalize_source_url(url)
    for recipe_id, source_url in (await session.execute(query.order_by(Recipe.created_at))).all():
        if normalize_source_url(source_url) == target:
            return recipe_id
    return None


async def _run_pipeline(job: ImportJob, audience: ImportAudience) -> ImportResult:
    if job.kind == ImportJobKind.URL:
        usage = gemini_svc.UsageTracker()
        captured_html = job.input.get("captured_html")
        on_extracting = functools.partial(_set_progress_step, job.id, ImportProgressStep.EXTRACTING)
        if captured_html:
            final_url = job.input.get("captured_final_url") or job.input["url"]
            outcome, metadata, source_capture = await extract_captured_html(
                job.input["url"], final_url, captured_html, usage, on_extracting=on_extracting,
            )
        else:
            outcome, metadata, source_capture = await acquire_and_extract_url(job.input["url"], usage, on_extracting=on_extracting)
        if isinstance(outcome, FailedOutcome):
            raise ImportPipelineFailure(outcome.reason.value.lower(), outcome.failed_stage.value, _residential_attempt(outcome), _failure_summary(outcome))
        await _set_progress_step(job.id, ImportProgressStep.ENRICHING)
        recipe = await _enrich_v2(outcome.recipe, audience, usage)
        return ImportResult(
            stage="transcript", recipe=recipe, metadata=metadata,
            outcome=outcome.outcome, issue_codes=[code.value for code in outcome.issue_codes],
            evidence=[item.model_dump(mode="json") for item in outcome.evidence],
            trace=[item.model_dump(mode="json") for item in outcome.trace],
            source_capture=source_capture,
        )
    elif job.kind == ImportJobKind.TEXT:
        usage = gemini_svc.UsageTracker()
        outcome = await extract_pasted_text(job.input["text"], usage)
        if isinstance(outcome, FailedOutcome):
            raise ImportPipelineFailure(outcome.reason.value.lower(), outcome.failed_stage.value, summary=_failure_summary(outcome))
        await _set_progress_step(job.id, ImportProgressStep.ENRICHING)
        recipe = await _enrich_v2(outcome.recipe, audience, usage)
        return ImportResult(
            stage="transcript", recipe=recipe, metadata=ImportMetadata(),
            outcome=outcome.outcome, issue_codes=[code.value for code in outcome.issue_codes],
            evidence=[item.model_dump(mode="json") for item in outcome.evidence],
            trace=[item.model_dump(mode="json") for item in outcome.trace],
            source_capture={"schema_version": 1, "kind": "text", "text": job.input["text"][:20000]},
        )
    else:
        mime_type = job.input.get("mime_type", "image/jpeg")
        encoded = job.input.get("image_base64", "")
        if mime_type not in _IMAGE_MIME_TYPES or len(encoded) > ((_MAX_IMAGE_BYTES + 2) // 3) * 4:
            raise ImportPipelineFailure(FailureReason.INVALID_INPUT.value.lower(), "input")
        try:
            image_data = base64.b64decode(encoded, validate=True)
        except (ValueError, base64.binascii.Error):
            raise ImportPipelineFailure(FailureReason.INVALID_INPUT.value.lower(), "input") from None
        if not image_data or len(image_data) > _MAX_IMAGE_BYTES:
            raise ImportPipelineFailure(FailureReason.INVALID_INPUT.value.lower(), "input")
        usage = gemini_svc.UsageTracker()
        try:
            transcript = await gemini_svc.transcribe_image_text(image_data, mime_type, model=job.model, usage=usage)
        except TimeoutError:
            raise ImportPipelineFailure(FailureReason.MODEL_TIMEOUT.value.lower(), "transcript") from None
        except Exception as error:
            message = str(error).lower()
            reason = (FailureReason.MODEL_RATE_LIMITED if "429" in message or "resource_exhausted" in message
                      else FailureReason.TRANSCRIPTION_FAILED)
            raise ImportPipelineFailure(reason.value.lower(), "transcript") from None
        if not transcript:
            raise ImportPipelineFailure(FailureReason.UNREADABLE_CONTENT.value.lower(), "transcript")
        if len(transcript) > _MAX_TRANSCRIPT_CHARS:
            raise ImportPipelineFailure(FailureReason.INVALID_INPUT.value.lower(), "transcript")
        await _set_progress_step(job.id, ImportProgressStep.EXTRACTING)
        outcome = await extract_image_transcript(transcript, usage)
        if isinstance(outcome, FailedOutcome):
            raise ImportPipelineFailure(outcome.reason.value.lower(), outcome.failed_stage.value, summary=_failure_summary(outcome))
        await _set_progress_step(job.id, ImportProgressStep.ENRICHING)
        recipe = await _enrich_v2(outcome.recipe, audience, usage)
        return ImportResult(
            stage="transcript", recipe=recipe, metadata=ImportMetadata(),
            outcome=outcome.outcome, issue_codes=[code.value for code in outcome.issue_codes],
            evidence=[item.model_dump(mode="json") for item in outcome.evidence],
            trace=[item.model_dump(mode="json") for item in outcome.trace],
            source_capture={
                "schema_version": 1, "kind": "image", "mime_type": mime_type,
                "image_base64": encoded, "transcript": transcript,
                "capture": {"status": "complete", "errors": []},
            },
        )


def _is_transient(error: Exception) -> bool:
    if isinstance(error, ImportPipelineFailure):
        return error.code in {
            FailureReason.SOURCE_FETCH_FAILED.value.lower(),
            FailureReason.EGRESS_UNAVAILABLE.value.lower(),
            FailureReason.TRANSCRIPTION_FAILED.value.lower(),
            FailureReason.MODEL_TIMEOUT.value.lower(),
            FailureReason.MODEL_RATE_LIMITED.value.lower(),
            FailureReason.UNKNOWN_ERROR.value.lower(),
        }
    if isinstance(error, (httpx.NetworkError, httpx.TimeoutException, TimeoutError, ConnectionError)):
        return True
    if isinstance(error, httpx.HTTPStatusError):
        return error.response.status_code in (500, 503)
    message = str(error).lower()
    return "429" in message or "500" in message or "503" in message or "rate limit" in message or "timeout" in message


def _source_host_is_html(source_url: str | None) -> bool:
    from urllib.parse import urlsplit

    host = (urlsplit(source_url or "").hostname or "").lower().removeprefix("www.")
    social_hosts = ("instagram.com", "tiktok.com", "youtube.com", "youtu.be", "facebook.com", "fb.watch")
    return not any(host == domain or host.endswith(f".{domain}") for domain in social_hosts)


def _final_source_kind(input_kind: str, source_capture: dict) -> str:
    captured_kind = source_capture.get("kind")
    if captured_kind in {"html", "social", "text", "image"}:
        return captured_kind
    return {ImportJobKind.URL: "html", ImportJobKind.TEXT: "text", ImportJobKind.IMAGE: "image"}.get(input_kind, "unknown")


async def _fail_or_retry(job_id: uuid.UUID, error: Exception) -> None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        job = await session.scalar(select(ImportJob).where(ImportJob.id == job_id).with_for_update())
        if job is None or job.status == ImportJobStatus.CANCELLED:
            return
        _record_residential(job, getattr(error, "residential", None))
        if _is_transient(error) and job.retry_count < _MAX_IMPORT_RETRIES:
            job.status = ImportJobStatus.PENDING
            job.progress_step = None
            job.retry_count += 1
            job.next_attempt_at = now + timedelta(seconds=_IMPORT_RETRY_DELAY_SECONDS)
            job.diagnostic_error = str(error)[:500]
            if isinstance(error, ImportPipelineFailure):
                job.failure_code = error.code if error.code in ImportFailureCode._value2member_map_ else ImportFailureCode.UNKNOWN_ERROR
                job.failure_stage = error.stage
                job.outcome = "failed"
            job.updated_at = now
            await _event_for_job(session, job, "import_job.retry_scheduled")
        else:
            job.status = ImportJobStatus.FAILED
            job.progress_step = None
            # The user already shared the page, so asking them to share it again would go in circles.
            shared_page_blocked = bool(job.input.get("shared_by_user")) and getattr(error, "code", None) == ImportFailureCode.SOURCE_BLOCKED
            job.input = _without_captured_html(job.input)
            if shared_page_blocked:
                job.failure_code = ImportFailureCode.NO_RECIPE_CONTENT
                job.failure_stage = error.stage
                job.outcome = "failed"
            elif isinstance(error, ImportPipelineFailure) and error.code in ImportFailureCode._value2member_map_:
                job.failure_code = error.code
                job.failure_stage = error.stage
                job.outcome = "failed"
            elif isinstance(error, ImportPipelineFailure) and error.code == ImportFailureCode.USER_ACTION_REQUIRED.value:
                job.failure_code = ImportFailureCode.USER_ACTION_REQUIRED
            else:
                job.failure_code = ImportFailureCode.RETRIES_EXHAUSTED if _is_transient(error) else ImportFailureCode.EXTRACTION_FAILED
            job.diagnostic_error = str(error)[:500] if isinstance(error, ImportPipelineFailure) else type(error).__name__
            job.next_attempt_at = None
            job.updated_at = now
            auto_spawned_child = job.parent_recipe_id is not None and not job.input.get("requested_by_user")
            if auto_spawned_child:  # the linked line just stays unresolved and can be imported on tap
                job.dismissed_at = now
            await _event_for_job(session, job, "import_job.dismissed" if auto_spawned_child else "import_job.failed")
            if job.parent_recipe_id is not None and not shared_page_blocked and job.failure_code in NON_RECIPE_FAILURE_CODES:
                await mark_link_external(session, job.parent_recipe_id, job.input.get("url"))
            await finalize_parent_of_child(session, job)
            if job.failure_code != ImportFailureCode.AI_CONSENT_REQUIRED:  # expected, not an incident
                report_recipe_import_failure(
                    input_kind=("html" if _source_host_is_html(job.input.get("url")) else "social") if job.kind == ImportJobKind.URL else ("text" if job.kind == ImportJobKind.TEXT else "image"),
                    source_url=job.input.get("url") if job.kind == ImportJobKind.URL else None,
                    reason=job.failure_code,
                    failure_stage=job.failure_stage,
                    source_kind=("html" if _source_host_is_html(job.input.get("url")) else "social") if job.kind == ImportJobKind.URL else str(job.kind),
                    error=None if isinstance(error, ImportPipelineFailure) else error,
                    residential_step=error.residential[0] if getattr(error, "residential", None) else None,
                    job_id=job.id,
                    job_kind=str(job.kind),
                    user_id=job.user_id,
                    summary=getattr(error, "summary", None),
                    retry_count=job.retry_count,
                    diagnostic_error=job.diagnostic_error,
                )
        await session.commit()


async def _process_job(job_id: uuid.UUID) -> None:
    with job_sentry_scope("recipe_import", job_id=job_id):
        await _process_job_in_scope(job_id)


async def _process_job_in_scope(job_id: uuid.UUID) -> None:
    try:
        async with async_session_maker() as session:
            job = await session.get(ImportJob, job_id)
            if job is None or job.status != ImportJobStatus.RUNNING:
                return
            apply_job_identity(
                sentry_sdk.get_isolation_scope(), job_id=job_id, job_kind=str(job.kind), user_id=job.user_id,
            )
            if not await _is_member(session, job):
                job.status = ImportJobStatus.FAILED
                job.progress_step = None
                job.failure_code = ImportFailureCode.HOUSEHOLD_ACCESS_CHANGED
                job.input = _without_captured_html(job.input)
                job.next_attempt_at = None
                await _event_for_job(session, job, "import_job.failed")
                await finalize_parent_of_child(session, job)
                await session.commit()
                return
            if not await ai_consent.owner_allows_ai(session, job.user_id):
                raise ImportPipelineFailure(ai_consent.AI_CONSENT_REQUIRED, "consent")
            if _checks_for_duplicate(job):
                duplicate_id = await _find_duplicate_recipe_id(session, job)
                if duplicate_id is not None:
                    job.status = ImportJobStatus.FAILED
                    job.progress_step = None
                    job.failure_code = ImportFailureCode.DUPLICATE_RECIPE
                    job.duplicate_recipe_id = duplicate_id
                    job.next_attempt_at = None
                    job.updated_at = datetime.utcnow()
                    await _event_for_job(session, job, "import_job.failed")
                    await session.commit()
                    return
            audience = await import_audience(session, job.user_id, job.household_id, job.parent_recipe_id)
            session.expunge(job)
        result = await _run_pipeline(job, audience)
        await _set_progress_step(job_id, ImportProgressStep.SAVING)
        async with async_session_maker() as session:
            current = await session.scalar(select(ImportJob).where(ImportJob.id == job_id).with_for_update())
            if current is None or current.status == ImportJobStatus.CANCELLED:
                return
            if current.result_recipe_id is not None:
                current.status = ImportJobStatus.SUCCEEDED
                current.progress_step = None
                current.updated_at = datetime.utcnow()
                if current.parent_recipe_id is not None:
                    existing = await session.get(Recipe, current.result_recipe_id)
                    if existing is not None:
                        await attach_child_to_parent(session, current.parent_recipe_id, existing, current.input.get("url"))
                    await finalize_parent_of_child(session, current)
                await session.commit()
                return
            if not await _is_member(session, current):
                current.status = ImportJobStatus.FAILED
                current.progress_step = None
                current.failure_code = ImportFailureCode.HOUSEHOLD_ACCESS_CHANGED
                current.input = _without_captured_html(current.input)
                current.next_attempt_at = None
                await _event_for_job(session, current, "import_job.failed")
                await finalize_parent_of_child(session, current)
                await session.commit()
                return
            recipe = await _replace_recipe(session, current, result) or await _save_recipe(session, current, result)
            source_url = current.input.get("url") if current.kind == ImportJobKind.URL else None
            child_job_ids: list[uuid.UUID] = []
            try:
                async with session.begin_nested():  # linking is best-effort; never lose the imported recipe
                    if current.parent_recipe_id is None:
                        child_job_ids = await spawn_linked_imports(
                            session, recipe, user_id=current.user_id, household_id=current.household_id,
                        )
                    else:
                        await attach_child_to_parent(session, current.parent_recipe_id, recipe, source_url)
            except Exception as error:
                log.warning("Linked recipe handling failed for job %s (%s)", job_id, type(error).__name__)
                report_service_failure("linked_recipe_handling", error=error)
            awaiting_children = bool(child_job_ids)
            current.status = ImportJobStatus.AWAITING_CHILDREN if awaiting_children else ImportJobStatus.SUCCEEDED
            current.progress_step = ImportProgressStep.LINKING if awaiting_children else None
            current.outcome = result.outcome or "complete"
            current.failure_code = None
            current.failure_stage = None
            residential_step = _RESIDENTIAL_STEP_BY_STATUS.get(str(result.source_capture.get("render_status")))
            _record_residential(current, (residential_step, "ok") if residential_step else None)
            current.result_recipe_id = recipe.id
            if current.parent_recipe_id is None:  # a child keeps its URL so a retry can still find the parent's link
                current.input = {}
            else:
                current.input = _without_captured_html(current.input)
            current.next_attempt_at = None
            current.updated_at = datetime.utcnow()
            await _event_for_job(session, current, "import_job.running" if awaiting_children else "import_job.succeeded")
            await finalize_parent_of_child(session, current)
            source_kind = _final_source_kind(current.kind, result.source_capture)
            renderer_status = result.source_capture.get("render_status")
            fallback_status = result.source_capture.get("fallback_status")
            analytics_event = None
            if current.parent_recipe_id is None:
                analytics_event = dict(
                    job_id=job_id,
                    user_id=current.user_id,
                    source_type=analytics_svc.classify_source_type(source_url),
                    entry_point=current.entry_point,
                    duration_seconds=(datetime.utcnow() - (current.started_at or current.created_at)).total_seconds(),
                    used_residential_proxy=current.residential_step is not None,
                    has_nutrition=recipe.nutrition_status != "unknown",
                )
            auto_substituted = _auto_substituted_count(recipe.components or [])
            await session.commit()
            if analytics_event is not None:
                await analytics_svc.track_recipe_imported(**analytics_event)
            if auto_substituted:
                await analytics_svc.track_allergen_substitute_applied(
                    user_id=current.user_id, auto=True, count=auto_substituted,
                )
            report_missing_critical_fields(
                input_kind=source_kind,
                source_kind=source_kind,
                issue_codes=result.issue_codes,
                source_url=source_url,
                final_outcome=result.outcome,
                failure_stage=result.stage,
                renderer_status=renderer_status,
                fallback_status=fallback_status,
                job_id=job_id,
                job_kind=str(current.kind),
                user_id=current.user_id,
            )
    except Exception as error:
        log.warning("Import job %s failed (%s)", job_id, type(error).__name__)
        await _fail_or_retry(job_id, error)


async def _requeue_stale() -> None:
    async with async_session_maker() as session:
        stale = list((await session.scalars(
            select(ImportJob).where(ImportJob.status == ImportJobStatus.RUNNING).with_for_update(skip_locked=True)
        )).all())
        for job in stale:
            job.status = ImportJobStatus.PENDING
            job.progress_step = None
            job.next_attempt_at = datetime.utcnow()
            job.updated_at = datetime.utcnow()
            await _event_for_job(session, job, "import_job.retry_scheduled")
        stale_embeddings = list((await session.scalars(
            select(RecipeEmbedding)
            .where(RecipeEmbedding.status == EmbeddingStatus.RUNNING)
            .with_for_update(skip_locked=True)
        )).all())
        for embedding in stale_embeddings:
            embedding.status = EmbeddingStatus.PENDING
            embedding.next_attempt_at = datetime.utcnow()
            embedding.claimed_at = None
        await session.commit()


async def _claim_embedding_job() -> uuid.UUID | None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        job = await session.scalar(
            select(RecipeEmbedding)
            .where(
                RecipeEmbedding.status == EmbeddingStatus.PENDING,
                RecipeEmbedding.next_attempt_at <= now,
                ai_consent.recipe_owner_allows_ai_sql(RecipeEmbedding.recipe_id),
            )
            .order_by(RecipeEmbedding.next_attempt_at, RecipeEmbedding.created_at)
            .limit(1)
            .with_for_update(skip_locked=True)
        )
        if job is None:
            return None
        job.status = EmbeddingStatus.RUNNING
        job.claimed_at = now
        await session.commit()
        log.info("embedding_job_claimed recipe_id=%s", job.recipe_id)
        return job.recipe_id


async def _retry_embedding_job(recipe_id: uuid.UUID, error: Exception) -> None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        job = await session.scalar(select(RecipeEmbedding).where(RecipeEmbedding.recipe_id == recipe_id).with_for_update())
        if job is None:
            return
        job.retry_count += 1
        job.last_error = type(error).__name__[:500]
        job.claimed_at = None
        message = str(error).lower()
        retryable = any(value in message for value in ("429", "503", "timeout", "unavailable", "connection"))
        if not retryable or job.retry_count >= settings.embedding_retry_cap:
            job.status = EmbeddingStatus.FAILED
            job.next_attempt_at = None
            log.warning("embedding_job_terminal_failure recipe_id=%s retries=%d", recipe_id, job.retry_count)
            report_service_failure("recipe_embedding", error=error)
        else:
            job.status = EmbeddingStatus.PENDING
            delay = settings.embedding_retry_base_seconds * (2 ** min(job.retry_count - 1, 6))
            job.next_attempt_at = now + timedelta(seconds=delay)
            log.warning("embedding_job_retry recipe_id=%s retries=%d", recipe_id, job.retry_count)
        await session.commit()


async def _park_embedding_job(recipe_id: uuid.UUID) -> None:
    """Put a claimed job back to pending without burning a retry; the claim query skips it while AI is declined."""
    async with async_session_maker() as session:
        await session.execute(
            update(RecipeEmbedding)
            .where(RecipeEmbedding.recipe_id == recipe_id, RecipeEmbedding.status == EmbeddingStatus.RUNNING)
            .values(status=EmbeddingStatus.PENDING, claimed_at=None)
        )
        await session.commit()


async def _process_embedding_job(recipe_id: uuid.UUID) -> None:
    with job_sentry_scope("recipe_embedding"):
        await _process_embedding_job_in_scope(recipe_id)


async def _process_embedding_job_in_scope(recipe_id: uuid.UUID) -> None:
    try:
        async with async_session_maker() as session:
            recipe = await session.scalar(select(Recipe).where(Recipe.id == recipe_id))
            if recipe is None:
                return
            if not await ai_consent.owner_allows_ai(session, recipe.author_id):
                await _park_embedding_job(recipe_id)  # declined after the claim; resumes once the user agrees
                return
            document = build_embedding_document(recipe)
            document_hash = embedding_document_hash(document)
        vector = await generate_embedding(document, "RETRIEVAL_DOCUMENT")
        async with async_session_maker() as session:
            job = await session.scalar(select(RecipeEmbedding).where(RecipeEmbedding.recipe_id == recipe_id).with_for_update())
            recipe = await session.scalar(select(Recipe).where(Recipe.id == recipe_id))
            if job is None or recipe is None or job.status != EmbeddingStatus.RUNNING:
                return
            current_hash = embedding_document_hash(build_embedding_document(recipe))
            if current_hash != document_hash:
                job.status = EmbeddingStatus.PENDING
                job.next_attempt_at = datetime.utcnow()
                job.claimed_at = None
                await session.commit()
                return
            await session.execute(
                update(RecipeEmbedding)
                .where(RecipeEmbedding.recipe_id == recipe_id)
                .values(
                    embedding=text("CAST(:embedding AS vector)"),
                    model=settings.gemini_embedding_model,
                    dimensions=settings.gemini_embedding_dimensions,
                    document_version=settings.embedding_document_version,
                    document_hash=document_hash,
                    source_updated_at=recipe.updated_at,
                    status=EmbeddingStatus.SUCCEEDED,
                    retry_count=0,
                    next_attempt_at=None,
                    last_error=None,
                    claimed_at=None,
                ),
                {"embedding": _vector_literal(vector)},
            )
            await session.commit()
            log.info("embedding_job_completed recipe_id=%s dimensions=%d", recipe_id, len(vector))
    except Exception as error:
        await _retry_embedding_job(recipe_id, error)


async def _embedding_worker_loop() -> None:
    while True:
        recipe_id = await _claim_embedding_job()
        if recipe_id is None:
            await asyncio.sleep(_POLL_INTERVAL_SECONDS)
            continue
        await _process_embedding_job(recipe_id)


_PUSH_ALERT_EVENTS = ("import_job.succeeded", "import_job.failed")
_PUSH_RETRACT_EVENTS = ("import_job.created", "import_job.dismissed", "import_job.cancelled")
_PUSH_MAX_ATTEMPTS = 3
_PUSH_RETRY_DELAY = timedelta(seconds=30)
_PUSH_RETRACT_WINDOW = timedelta(hours=1)


def _import_alert_keys(event: ImportJobEvent) -> tuple[str, str]:
    failure_code = event.payload.get("failure_code")
    if event.type == "import_job.succeeded":
        return "import_succeeded_title", "import_succeeded_body"
    if failure_code == ImportFailureCode.DUPLICATE_RECIPE:
        return "import_duplicate_title", "import_duplicate_body"
    if failure_code in (ImportFailureCode.USER_ACTION_REQUIRED, ImportFailureCode.SOURCE_BLOCKED):
        return "import_user_action_title", "import_user_action_body"
    return "import_failed_title", "import_failed_body"


async def _has_prior_failed_push(session: AsyncSession, event: ImportJobEvent) -> bool:
    return await session.scalar(
        select(ImportJobEvent.id).where(
            ImportJobEvent.job_id == event.job_id,
            ImportJobEvent.type == "import_job.failed",
            ImportJobEvent.push_dispatched_at.is_not(None),
            ImportJobEvent.id < event.id,
        ).limit(1)
    ) is not None


async def _push_for_event(session: AsyncSession, event: ImportJobEvent, job: ImportJob | None) -> push_svc.DeliveryOutcome:
    collapse_id = f"import:{event.job_id}"
    if job is None or job.parent_recipe_id is not None:
        return push_svc.DeliveryOutcome()

    if event.type in _PUSH_RETRACT_EVENTS:
        if event.created_at < datetime.utcnow() - _PUSH_RETRACT_WINDOW or not await _has_prior_failed_push(session, event):
            return push_svc.DeliveryOutcome()
        return await push_svc.retract(session, event.user_id, collapse_id=collapse_id)

    success = event.type == "import_job.succeeded"
    if not success and (job.status != ImportJobStatus.FAILED or job.dismissed_at is not None):
        return push_svc.DeliveryOutcome()

    title_key, body_key = _import_alert_keys(event)
    params: dict[str, str] = {}
    recipe_id = event.payload.get("result_recipe_id")
    recipe_title: str | None = None
    if success and recipe_id:
        recipe_title = await session.scalar(select(Recipe.title).where(Recipe.id == uuid.UUID(str(recipe_id))))
        if recipe_title:
            body_key = "import_succeeded_body_titled"
            params["title"] = push_svc.shorten_title(recipe_title)
    outcome = await push_svc.notify_user(
        session,
        event.user_id,
        kind="recipe_imported" if success else "recipe_failed",
        title_key=title_key,
        body_key=body_key,
        params=params,
        data={"job_id": str(event.job_id), "recipe_id": recipe_id},
        collapse_id=collapse_id,
        thread_id="imports",
    )
    if success and recipe_title and job.household_id is not None:
        try:
            await push_svc.notify_household_recipe_added(
                session, actor_id=event.user_id, household_ids=[job.household_id],
                recipe_id=uuid.UUID(str(recipe_id)), recipe_title=recipe_title,
            )
        except Exception as error:
            log.warning("Household recipe push failed: %s", type(error).__name__)
    return outcome


async def _deliver_pushes() -> None:
    now = datetime.utcnow()
    async with async_session_maker() as session:
        events = list((await session.scalars(
            select(ImportJobEvent)
            .where(
                ImportJobEvent.type.in_(_PUSH_ALERT_EVENTS + _PUSH_RETRACT_EVENTS),
                ImportJobEvent.push_dispatched_at.is_(None),
                or_(ImportJobEvent.next_push_attempt_at.is_(None), ImportJobEvent.next_push_attempt_at <= now),
            )
            .order_by(ImportJobEvent.id)
            .with_for_update(skip_locked=True)
            .limit(20)
        )).all())
        jobs = {
            job.id: job
            for job in (await session.scalars(select(ImportJob).where(ImportJob.id.in_({event.job_id for event in events})))).all()
        }
        for event in events:
            event.push_attempt_count += 1
            outcome = await _push_for_event(session, event, jobs.get(event.job_id))
            if outcome.should_retry and event.push_attempt_count < _PUSH_MAX_ATTEMPTS:
                event.next_push_attempt_at = now + _PUSH_RETRY_DELAY * event.push_attempt_count
                continue
            event.push_dispatched_at = datetime.utcnow()
            event.next_push_attempt_at = None
            await session.flush()
        await session.commit()


async def _worker_loop() -> None:
    while True:
        job_id = await _claim_job()
        if job_id is None:
            await asyncio.sleep(_POLL_INTERVAL_SECONDS)
            continue
        await _process_job(job_id)


async def _push_loop() -> None:
    while True:
        with job_sentry_scope("import_push_relay"):
            try:
                await _deliver_pushes()
            except Exception as error:
                log.warning("Import push relay failed: %s", type(error).__name__)
                report_service_failure("import_push_relay", error=error)
        await asyncio.sleep(_POLL_INTERVAL_SECONDS)


async def _awaiting_children_loop() -> None:
    while True:
        with job_sentry_scope("import_awaiting_children"):
            try:
                async with async_session_maker() as session:
                    if await finalize_overdue_parents(session):
                        await session.commit()
            except Exception as error:
                log.warning("Awaiting-children sweep failed: %s", type(error).__name__)
                report_service_failure("import_awaiting_children", error=error)
        await asyncio.sleep(_AWAITING_CHILDREN_SWEEP_SECONDS)


async def run() -> None:
    await _requeue_stale()
    await recover_running_jobs()
    await asyncio.gather(
        *(_worker_loop() for _ in range(3)),
        *(_embedding_worker_loop() for _ in range(settings.embedding_worker_batch_size)),
        allergen_recheck_worker_loop(_POLL_INTERVAL_SECONDS),
        _push_loop(),
        live_activity_loop(),
        _awaiting_children_loop(),
        run_health_probe(),
        run_taxonomy_backfill(),
    )
