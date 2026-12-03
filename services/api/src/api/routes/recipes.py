import asyncio
import csv
import io
import json
import logging
import re
import uuid
from typing import Literal
from datetime import date as DateType, datetime, timedelta, timezone
import secrets

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import and_, delete, exists, func, insert, or_, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.config import settings
from api.database import get_async_session
from api.models import (
    HouseholdMember,
    ImportJob,
    ImportJobStatus,
    LinkedRecipeImportOut,
    LinkedRecipeImportRequest,
    MealPlanEntry,
    Recipe,
    RecipeDuplicateRequest,
    RecipeDuplication,
    RecipeSourceEvidence,
    MAX_BULK_RECIPE_IDS,
    RecipeHouseholdsAddRequest,
    RecipeHouseholdsMoveRequest,
    RecipeHouseholdsRequest,
    RecipePublicShare,
    RecipePublicShareOut,
    RecipeEmbedding,
    RecipeOrderRequest,
    RecipeOut,
    RelatedRecipeRequest,
    RecipeSaveRequest,
    clamp_servings,
    SaveComponent,
    recipe_households_table,
    recipe_related_recipes_table,
    user_recipe_favourites_table,
)
from api.routes.context import get_active_household_id, get_scope_key
from api.services.embeddings import _vector_literal, generate_embedding, queue_recipe_embedding
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.recipe_duplication import build_recipe_copy
from api.services.recipe_edit_locks import recipe_edit_locks
from api.services.related_recipes import add_related_recipes
from api.services.monitoring import report_service_failure
from api.constants import ALLERGENS
from api.services import allergen_substitutes
from api.services.allergen_keys import (
    EMPTY_FLAG,
    analysis_text,
    check_key,
    flag_at,
    components_fully_checked,
    viewer_components,
)
from api.services.allergen_rechecks import active_allergens_for, ensure_allergen_checks, household_recheck_status
from api.services.linked_recipes import (
    import_linked_recipe,
    normalize_link,
    preserved_external_urls,
    recipe_link_urls,
    with_link_kinds,
    without_self_links,
)
from api.services.text_sanitizing import sanitize_recipe
from api.taxonomy import RecipeTaxonomy, normalize_taxonomy
from api.users import User, current_active_user, presence_nickname

router = APIRouter(prefix="/recipes", tags=["recipes"])
log = logging.getLogger(__name__)

_CSV_FIELDS = ["title", "servings", "kcal_per_serving", "thumbnail_url", "creator_handle", "components"]
_PUBLIC_SHARE_LIFETIME = timedelta(days=7)


@router.get("/allergen-recheck-status")
async def allergen_recheck_status(
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int | bool]:
    return await household_recheck_status(session, household_id)


def _recipe_filter(household_id: uuid.UUID):
    return exists(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.household_id == household_id,
            recipe_households_table.c.recipe_id == Recipe.id,
        )
    )


def _not_awaiting_children():
    return ~exists(
        select(ImportJob.id).where(
            ImportJob.result_recipe_id == Recipe.id,
            ImportJob.status == ImportJobStatus.AWAITING_CHILDREN,
        )
    )


def _recipe_write_filter(household_id: uuid.UUID, recipe_id: uuid.UUID):
    return and_(Recipe.id == recipe_id, _recipe_filter(household_id))


def _raise_if_locked_by_other(recipe_id: uuid.UUID, user: User, client_id: str | None) -> None:
    holder = recipe_edit_locks.holder_other_than(recipe_id, user.id, client_id)
    if holder is not None:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "recipe_locked",
                "editor": holder.nickname,
                "same_user": holder.user_id == user.id,
            },
        )


def _public_share_token() -> str:
    return secrets.token_urlsafe(32)


def _apply_taxonomy(recipe: Recipe, taxonomy: RecipeTaxonomy | None) -> None:
    if taxonomy is None:
        return
    recipe.set_taxonomy(normalize_taxonomy(taxonomy))
    recipe.taxonomy_user_edited = True


async def _get_favourite_ids(session: AsyncSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    result = await session.execute(
        select(user_recipe_favourites_table.c.recipe_id)
        .where(user_recipe_favourites_table.c.user_id == user_id)
    )
    return {row[0] for row in result}


async def _get_household_ids_map(session: AsyncSession, recipe_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[uuid.UUID]]:
    if not recipe_ids:
        return {}
    result = await session.execute(
        select(recipe_households_table.c.recipe_id, recipe_households_table.c.household_id)
        .where(recipe_households_table.c.recipe_id.in_(recipe_ids))
    )
    household_ids_map: dict[uuid.UUID, list[uuid.UUID]] = {}
    for recipe_id, household_id in result.all():
        household_ids_map.setdefault(recipe_id, []).append(household_id)
    return household_ids_map


async def _link_recipe_to_household(session: AsyncSession, recipe_id: uuid.UUID, household_id: uuid.UUID) -> None:
    await session.execute(
        pg_insert(recipe_households_table)
        .values(recipe_id=recipe_id, household_id=household_id, added_at=datetime.utcnow())
        .on_conflict_do_nothing(index_elements=["recipe_id", "household_id"])
    )


class _StoredFlags:
    """Stored ingredient flags that each edited line can claim once, by check key."""

    def __init__(self, stored_components: list[dict]) -> None:
        self._entries = [
            {"component": component_index, "line": line_index, "flag": flag, "used": False,
             "key": flag.get("checked_text") or check_key(analysis_text(stored["ingredients"][line_index], flag))}
            for component_index, stored in enumerate(stored_components)
            for line_index, flag in enumerate(stored.get("ingredient_flags") or [])
            if flag and line_index < len(stored.get("ingredients") or [])
        ]
        self._kept: dict[tuple[int, int], dict] = {}

    def keep_unchanged_lines(self, stored_components: list[dict], components: list[SaveComponent]) -> None:
        for component_index, component in enumerate(components):
            stored = stored_components[component_index] if component_index < len(stored_components) else {}
            stored_ingredients = stored.get("ingredients") or []
            for line_index, ingredient in enumerate(component.ingredients):
                if line_index >= len(stored_ingredients) or ingredient != stored_ingredients[line_index]:
                    continue
                entry = self._find(lambda candidate: candidate["component"] == component_index and candidate["line"] == line_index)
                if entry is not None:
                    entry["used"] = True
                    self._kept[(component_index, line_index)] = entry["flag"]

    def kept(self, component_index: int, line_index: int) -> dict | None:
        return self._kept.get((component_index, line_index))

    def take(self, key: str, component_index: int) -> dict | None:
        entry = (
            self._find(lambda candidate: candidate["key"] == key and candidate["component"] == component_index)
            or self._find(lambda candidate: candidate["key"] == key)
        )
        if entry is None:
            return None
        entry["used"] = True
        return entry["flag"]

    def _find(self, matches) -> dict | None:
        return next((entry for entry in self._entries if not entry["used"] and matches(entry)), None)


def _restored_flag(flag: dict) -> dict:
    if not flag.get("substitute_applied"):
        return dict(flag)
    return {**flag, "substitute_applied": False, "original_display": None, "original_values": None,
            "original_conversions": None}


def _applied_substitution_flag(incoming_flag, pool: _StoredFlags, component_index: int) -> dict:
    original = pool.take(check_key(incoming_flag.original_display), component_index)
    known = {"allergen": None, "allergens": None, "checked_text": None}
    if original:
        known = {key: original.get(key) for key in known}
    return {**incoming_flag.model_dump(), **known}


def _merge_ingredient_flags(
    stored: dict, component: SaveComponent, pool: _StoredFlags | None = None, component_index: int = 0,
) -> list[dict]:
    if pool is None:
        pool = _StoredFlags([stored])
        pool.keep_unchanged_lines([stored], [component])
    incoming_flags = component.ingredient_flags or []
    merged = []
    for index, ingredient in enumerate(component.ingredients):
        incoming_flag = incoming_flags[index] if index < len(incoming_flags) else None
        kept = pool.kept(component_index, index)
        if kept is not None:
            merged.append(kept)
        elif incoming_flag is not None and incoming_flag.substitute_applied and incoming_flag.original_display:
            merged.append(_applied_substitution_flag(incoming_flag, pool, component_index))
        else:
            found = pool.take(check_key(ingredient), component_index)
            merged.append(_restored_flag(found) if found else dict(EMPTY_FLAG))
    return merged


def _step_anchor_targets(component: SaveComponent, own_index: int) -> set[int]:
    return {target for target in component.step_ingredient_component or [] if target is not None and target != own_index}


def _step_anchors_still_valid(
    index: int,
    component: SaveComponent,
    stored_components: list[dict],
    new_components: list[SaveComponent],
) -> bool:
    ingredients_unchanged = component.ingredients == stored_components[index].get("ingredients", [])
    steps_unchanged = component.steps == stored_components[index].get("steps", [])
    if not ingredients_unchanged or not steps_unchanged:
        return False

    targets = _step_anchor_targets(component, index)
    if not targets:
        return True
    if len(new_components) != len(stored_components):
        return False
    return all(
        target < len(new_components)
        and new_components[target].ingredients == stored_components[target].get("ingredients", [])
        for target in targets
    )


def _only_substitution_toggles(component: SaveComponent, stored: dict) -> bool:
    stored_lines = stored.get("ingredients", [])
    if len(component.ingredients) != len(stored_lines):
        return False

    incoming_flags = component.ingredient_flags or []
    stored_flags = stored.get("ingredient_flags") or []
    for index, (line, stored_line) in enumerate(zip(component.ingredients, stored_lines)):
        if line == stored_line:
            continue
        incoming_flag = incoming_flags[index] if index < len(incoming_flags) else None
        stored_flag = stored_flags[index] if index < len(stored_flags) else None
        if incoming_flag is None or not isinstance(stored_flag, dict):
            return False
        if incoming_flag.substitute_applied == bool(stored_flag.get("substitute_applied")):
            return False
    return True


def _reconcile_component_derivatives(
    stored_components: list[dict],
    new_components: list[SaveComponent],
) -> list[SaveComponent]:
    result: list[SaveComponent] = []
    for index, component in enumerate(new_components):
        stored = stored_components[index] if index < len(stored_components) else None
        if stored is None:
            result.append(component.model_copy(update={"step_ingredient_line": None, "step_ingredient_component": None}))
            continue

        ingredients_unchanged = component.ingredients == stored.get("ingredients", [])
        # A swap or undo rewrites the affected lines in every variant on the client, so its variants stay valid.
        substitution_only = not ingredients_unchanged and _only_substitution_toggles(component, stored)
        steps_unchanged = component.steps == stored.get("steps", [])
        updates: dict[str, object] = {}

        for field in (
            "metric_ingredients", "imperial_ingredients",
            "metric_ingredient_conversions", "imperial_ingredient_conversions",
        ):
            incoming = getattr(component, field)
            if ingredients_unchanged:
                updates[field] = incoming or stored.get(field)
            else:
                updates[field] = incoming if substitution_only else None

        for field in ("metric_steps", "imperial_steps"):
            incoming = getattr(component, field)
            updates[field] = (incoming or stored.get(field)) if steps_unchanged else None

        if not _step_anchors_still_valid(index, component, stored_components, new_components):
            updates["step_ingredient_line"] = None
            updates["step_ingredient_component"] = None

        result.append(component.model_copy(update=updates))
    return result


def _carry_line_evidence(
    stored_lines: list[str],
    stored_evidence: list[dict],
    new_lines: list[str],
    empty_entry: dict,
) -> list[dict]:
    if not stored_evidence:
        return []

    unclaimed: dict[str, list[int]] = {}
    for index, line in enumerate(stored_lines[:len(stored_evidence)]):
        unclaimed.setdefault(line, []).append(index)

    matched = [unclaimed[line].pop(0) if unclaimed.get(line) else None for line in new_lines]
    claimed = {index for index in matched if index is not None}
    # An unmatched line still at a stored position is an in-place edit, so it keeps that line's source references.
    if len(new_lines) == len(stored_lines):
        matched = [
            index if index is not None or position in claimed or position >= len(stored_evidence) else position
            for position, index in enumerate(matched)
        ]

    return [stored_evidence[index] if index is not None else dict(empty_entry) for index in matched]


def _stored_component_evidence(stored: dict, component: SaveComponent) -> dict[str, list]:
    # Responses omit evidence, so clients cannot send it back; the stored copy is the only source of truth.
    return {
        "ingredient_evidence": _carry_line_evidence(
            stored.get("ingredients", []), stored.get("ingredient_evidence") or [],
            component.ingredients, {"references": [], "links": []},
        ),
        "step_evidence": _carry_line_evidence(
            stored.get("steps", []), stored.get("step_evidence") or [],
            component.steps, {"references": []},
        ),
        "name_evidence": stored.get("name_evidence") or [],
    }


def _server_link_kinds(stored: dict, links: list[str | None], source_url: str | None) -> list[str | None]:
    confirmed_external = preserved_external_urls(stored, links)
    return with_link_kinds([{"ingredient_links": links}], source_url, confirmed_external)[0]["ingredient_link_kinds"]


def _build_recipe_out(
    recipe: Recipe,
    favourite_ids: set[uuid.UUID] | None = None,
    household_ids: list[uuid.UUID] | None = None,
    viewer_allergens: frozenset[str] | None = None,
) -> RecipeOut:
    out = RecipeOut.model_validate(recipe)
    if viewer_allergens is not None:
        out.components = viewer_components(out.components, viewer_allergens)
    if recipe.author is not None:
        out.added_by = recipe.author.nickname or recipe.author.email
    if favourite_ids is not None:
        out.is_favourite = recipe.id in favourite_ids
    out.household_ids = household_ids or []
    return out


async def _viewer_allergens(session: AsyncSession, user: User, household_id: uuid.UUID | None = None) -> frozenset[str]:
    return await active_allergens_for(session, user.id, household_id or user.active_household_id)


_ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}")


def _parse_cook_counts_today(value: str, server_today: DateType) -> DateType:
    if _ISO_DATE_PATTERN.fullmatch(value) is None:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")
    try:
        parsed = DateType.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format, use YYYY-MM-DD")

    if abs((parsed - server_today).days) > 1:
        raise HTTPException(status_code=400, detail="today is too far from the server date")

    return parsed


def _cook_counts_statement(household_id: uuid.UUID, today: DateType):
    return (
        select(MealPlanEntry.recipe_id, func.count(MealPlanEntry.date.distinct()))
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.date < today,
            MealPlanEntry.recipe_id.is_not(None),
        )
        .group_by(MealPlanEntry.recipe_id)
    )


@router.get("/cook-counts")
async def recipe_cook_counts(
    today: str = Query(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int]:
    parsed_today = _parse_cook_counts_today(today, datetime.now(timezone.utc).date())
    result = await session.execute(_cook_counts_statement(household_id, parsed_today))

    return {str(recipe_id): count for recipe_id, count in result.all() if count > 0}


def _parse_recipe_ids(value: str) -> list[uuid.UUID]:
    try:
        recipe_ids = list(dict.fromkeys(uuid.UUID(part.strip()) for part in value.split(",") if part.strip()))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid recipe id")

    if len(recipe_ids) > MAX_BULK_RECIPE_IDS:
        raise HTTPException(status_code=400, detail="Too many recipe ids")

    return recipe_ids


def _planned_days_statement(household_id: uuid.UUID, recipe_ids: list[uuid.UUID], from_date: DateType):
    return (
        select(MealPlanEntry.recipe_id, func.count(MealPlanEntry.date.distinct()))
        .where(
            MealPlanEntry.household_id == household_id,
            MealPlanEntry.recipe_id.in_(recipe_ids),
            MealPlanEntry.date >= from_date,
        )
        .group_by(MealPlanEntry.recipe_id)
    )


@router.get("/planned-days")
async def recipe_planned_days(
    ids: str = Query(...),
    from_: str = Query(..., alias="from"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict[str, int]:
    recipe_ids = _parse_recipe_ids(ids)
    from_date = _parse_cook_counts_today(from_, datetime.now(timezone.utc).date())
    if not recipe_ids:
        return {}

    result = await session.execute(_planned_days_statement(household_id, recipe_ids, from_date))

    return {str(recipe_id): count for recipe_id, count in result.all() if count > 0}


@router.get("/stats")
async def recipe_stats(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    result = await session.execute(
        select(Recipe).where(_recipe_filter(household_id))
    )
    recipes = result.scalars().all()

    total = len(recipes)
    total_ingredients = sum(
        len(comp.get("ingredients", []))
        for r in recipes
        for comp in (r.components or [])
    )
    kcal_values = [r.kcal_per_serving for r in recipes if r.kcal_per_serving is not None]
    avg_kcal = round(sum(kcal_values) / len(kcal_values)) if kcal_values else None
    protein_values = [r.protein_per_serving for r in recipes if r.protein_per_serving is not None]
    avg_protein = round(sum(protein_values) / len(protein_values)) if protein_values else None
    fat_values = [r.fat_per_serving for r in recipes if r.fat_per_serving is not None]
    avg_fat = round(sum(fat_values) / len(fat_values)) if fat_values else None
    carbs_values = [r.carbs_per_serving for r in recipes if r.carbs_per_serving is not None]
    avg_carbs = round(sum(carbs_values) / len(carbs_values)) if carbs_values else None

    return {
        "total_recipes": total,
        "total_ingredients": total_ingredients,
        "avg_kcal": avg_kcal,
        "with_kcal": len(kcal_values),
        "avg_protein": avg_protein,
        "with_protein": len(protein_values),
        "avg_fat": avg_fat,
        "with_fat": len(fat_values),
        "avg_carbs": avg_carbs,
        "with_carbs": len(carbs_values),
    }


@router.get("/export")
async def export_recipes(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    result = await session.execute(
        select(Recipe)
        .where(_recipe_filter(household_id))
        .order_by(Recipe.created_at.desc())
    )
    recipes = result.scalars().all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(_CSV_FIELDS)
    for r in recipes:
        writer.writerow([
            r.title,
            r.servings if r.servings is not None else "",
            r.kcal_per_serving if r.kcal_per_serving is not None else "",
            r.thumbnail_url or "",
            r.creator_handle or "",
            json.dumps(r.components),
        ])

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=recipes.csv"},
    )


@router.post("/import")
async def import_recipes(
    file: UploadFile = File(...),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    content = await file.read()
    try:
        raw = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be UTF-8 encoded")

    reader = csv.DictReader(io.StringIO(raw))
    if not reader.fieldnames or "title" not in reader.fieldnames:
        raise HTTPException(status_code=400, detail="Invalid CSV: missing required columns")

    count = 0
    for row in reader:
        try:
            components = json.loads(row.get("components") or "[]")
        except json.JSONDecodeError:
            components = []

        recipe = Recipe(
            author_id=user.id,
            title=row.get("title") or "Untitled",
            servings=clamp_servings(int(row["servings"])) if row.get("servings") else None,
            kcal_per_serving=int(row["kcal_per_serving"]) if row.get("kcal_per_serving") else None,
            thumbnail_url=row.get("thumbnail_url") or None,
            creator_handle=row.get("creator_handle") or None,
            components=components,
        )
        sanitize_recipe(recipe)
        recipe.allergens_complete = components_fully_checked(recipe.components)
        session.add(recipe)
        await session.flush()
        await _link_recipe_to_household(session, recipe.id, household_id)
        await ensure_allergen_checks(session, [recipe.id])
        await queue_recipe_embedding(session, recipe)
        count += 1

    await session.commit()
    return {"imported": count}


@router.get("", response_model=list[RecipeOut])
async def list_recipes(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    result = await session.execute(
        select(Recipe)
        .where(_recipe_filter(household_id), _not_awaiting_children())
        .order_by(Recipe.position.asc().nullslast(), Recipe.created_at.desc())
    )
    recipes = result.scalars().all()
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return [
        _build_recipe_out(r, favourite_ids, household_ids_map.get(r.id), viewer_allergens)
        for r in recipes
    ]


@router.get("/mine", response_model=list[RecipeOut])
async def list_my_recipes(
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> list[RecipeOut]:
    result = await session.execute(
        select(Recipe)
        .where(Recipe.author_id == user.id, _not_awaiting_children())
        .order_by(Recipe.created_at.desc())
    )
    recipes = result.scalars().all()
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user)
    return [
        _build_recipe_out(r, favourite_ids, household_ids_map.get(r.id), viewer_allergens)
        for r in recipes
    ]


@router.get("/search", response_model=list[RecipeOut])
async def search_recipes(
    q: str = Query(min_length=3, max_length=300),
    limit: int | None = Query(default=None, ge=1, le=20),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    query = q.strip()
    if len(query) < 3 or not settings.semantic_search_enabled:
        return []
    try:
        vector = await asyncio.wait_for(generate_embedding(query, "RETRIEVAL_QUERY"), timeout=8)
        vector_literal = _vector_literal(vector)
        result_limit = min(limit or settings.semantic_search_max_results, settings.semantic_search_max_results)
        distance = RecipeEmbedding.embedding.op("<=>")(text("CAST(:query_vector AS vector)"))
        similarity = 1 - distance
        recipes = list((await session.scalars(
            select(Recipe)
            .join(RecipeEmbedding, RecipeEmbedding.recipe_id == Recipe.id)
            .where(
                _recipe_filter(household_id),
                _not_awaiting_children(),
                RecipeEmbedding.model == settings.gemini_embedding_model,
                RecipeEmbedding.dimensions == settings.gemini_embedding_dimensions,
                RecipeEmbedding.document_version == settings.embedding_document_version,
                RecipeEmbedding.status == "succeeded",
                similarity >= settings.semantic_search_similarity_cutoff,
            )
            .order_by(distance)
            .limit(result_limit)
            .params(query_vector=vector_literal)
        )).unique().all())
        favourite_ids = await _get_favourite_ids(session, user.id)
        household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
        viewer_allergens = await _viewer_allergens(session, user, household_id)
        return [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in recipes]
    except Exception as error:
        log.warning("semantic_search_failed query_length=%d error=%s", len(query), type(error).__name__)
        report_service_failure("semantic_search", error=error)
        return []


class EditLockBody(BaseModel):
    action: Literal["start", "keepalive", "stop"]


@router.post("/{recipe_id}/edit-lock", status_code=204)
async def update_edit_lock(
    recipe_id: uuid.UUID,
    body: EditLockBody,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    result = await session.execute(
        select(Recipe.id).where(_recipe_write_filter(household_id, recipe_id))
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    if body.action == "stop":
        recipe_edit_locks.release(recipe_id, user.id, client_id)
        return

    _raise_if_locked_by_other(recipe_id, user, client_id)
    recipe_edit_locks.acquire(recipe_id, user.id, client_id, presence_nickname(user))


# NOTE: /stream must be defined before /{recipe_id}
@router.get("/stream")
async def stream_recipes(
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> StreamingResponse:
    scope = get_scope_key("recipes", user.id, household_id)
    # Long-lived SSE: return the DB connection now, or open streams exhaust the pool.
    await session.close()

    async def event_gen():
        q = await broadcaster.subscribe(scope)
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"data: {json.dumps(event)}\n\n"
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
        finally:
            broadcaster.unsubscribe(scope, q)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("", response_model=RecipeOut, status_code=201)
async def save_recipe(
    body: RecipeSaveRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    recipe = Recipe(
        author_id=user.id,
        title=body.title,
        servings=body.servings,
        total_time_minutes=body.total_time_minutes,
        kcal_per_serving=body.kcal_per_serving,
        protein_per_serving=body.protein_per_serving,
        fat_per_serving=body.fat_per_serving,
        carbs_per_serving=body.carbs_per_serving,
        thumbnail_url=body.thumbnail_url,
        creator_handle=body.creator_handle,
        source_url=body.source_url,
        notes=body.notes,
        components=without_self_links([c.model_dump() for c in body.components], body.source_url),
    )
    sanitize_recipe(recipe)
    recipe.allergens_complete = components_fully_checked(recipe.components)
    session.add(recipe)
    await session.flush()
    await _link_recipe_to_household(session, recipe.id, household_id)
    _apply_taxonomy(recipe, body.taxonomy)
    await session.flush()
    await ensure_allergen_checks(session, [recipe.id])
    await queue_recipe_embedding(session, recipe)
    await session.commit()
    await session.refresh(recipe)

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe.id)})

    return _build_recipe_out(recipe, household_ids=[household_id], viewer_allergens=await _viewer_allergens(session, user, household_id))


@router.patch("/order", status_code=204)
async def reorder_recipes(
    body: RecipeOrderRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> None:
    for position, recipe_id in enumerate(body.ids):
        result = await session.execute(
            select(Recipe).where(_recipe_write_filter(household_id, recipe_id))
        )
        recipe = result.scalar_one_or_none()
        if recipe is not None:
            recipe.position = position
    await session.commit()

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed"})


@router.get("/{recipe_id}", response_model=RecipeOut)
async def get_recipe(
    recipe_id: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    try:
        parsed_recipe_id = uuid.UUID(recipe_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Recipe unavailable")

    recipe = await session.scalar(
        select(Recipe).where(
            Recipe.id == parsed_recipe_id,
            or_(Recipe.author_id == user.id, _recipe_filter(household_id)),
        )
    )
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe unavailable")

    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return _build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens)


async def _existing_duplicate(session: AsyncSession, user_id: uuid.UUID, idempotency_key: str) -> Recipe | None:
    return await session.scalar(
        select(Recipe)
        .join(RecipeDuplication, RecipeDuplication.recipe_id == Recipe.id)
        .where(RecipeDuplication.user_id == user_id, RecipeDuplication.idempotency_key == idempotency_key)
    )


async def _duplicate_out(session: AsyncSession, recipe: Recipe, user: User, household_id: uuid.UUID) -> RecipeOut:
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    favourite_ids = await _get_favourite_ids(session, user.id)
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return _build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens)


async def _copied_thumbnail(thumbnail_url: str | None, recipe_id: uuid.UUID) -> str | None:
    if not thumbnail_url or not settings.r2_configured:
        return thumbnail_url

    from api.services import r2

    try:
        copied_url = await asyncio.to_thread(r2.copy_image, thumbnail_url, str(recipe_id))
    except Exception as exc:
        report_service_failure("image_copy", error=exc)
        raise HTTPException(status_code=502, detail="Could not copy the recipe photo")
    return copied_url or thumbnail_url


@router.post("/{recipe_id}/duplicate", response_model=RecipeOut, status_code=201)
async def duplicate_recipe(
    recipe_id: uuid.UUID,
    body: RecipeDuplicateRequest | None = None,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", min_length=1, max_length=128),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    user_id = user.id
    if idempotency_key:
        existing = await _existing_duplicate(session, user_id, idempotency_key)
        if existing is not None:
            return await _duplicate_out(session, existing, user, household_id)

    source = await session.scalar(
        select(Recipe).where(
            Recipe.id == recipe_id,
            or_(Recipe.author_id == user_id, _recipe_filter(household_id)),
        )
    )
    if source is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    title = body.title if body and body.title else f"{source.title} (copy)"
    duplicate = build_recipe_copy(source, user_id, title)
    sanitize_recipe(duplicate)
    session.add(duplicate)
    await session.flush()

    if idempotency_key:
        session.add(RecipeDuplication(user_id=user_id, idempotency_key=idempotency_key, recipe_id=duplicate.id))
        try:
            await session.flush()
        except IntegrityError:
            # A concurrent retry with the same key won the race; return its copy.
            await session.rollback()
            existing = await _existing_duplicate(session, user_id, idempotency_key)
            if existing is None:
                raise
            return await _duplicate_out(session, existing, user, household_id)

    duplicate.thumbnail_url = await _copied_thumbnail(source.thumbnail_url, duplicate.id)
    await _link_recipe_to_household(session, duplicate.id, household_id)
    await ensure_allergen_checks(session, [duplicate.id])
    await queue_recipe_embedding(session, duplicate)
    await session.commit()
    await session.refresh(duplicate)

    scope = get_scope_key("recipes", user_id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(duplicate.id)})

    return _build_recipe_out(duplicate, set(), [household_id], await _viewer_allergens(session, user, household_id))


@router.post("/{recipe_id}/public-share", response_model=RecipePublicShareOut)
async def create_public_share(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipePublicShareOut:
    recipe = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    now = datetime.utcnow()
    await session.execute(text("SELECT pg_advisory_xact_lock(hashtext(:recipe_id))"), {"recipe_id": str(recipe_id)})
    share = await session.scalar(select(RecipePublicShare).where(RecipePublicShare.recipe_id == recipe_id).with_for_update())
    if share is None:
        token = _public_share_token()
        while await session.scalar(select(RecipePublicShare.id).where(RecipePublicShare.token == token)):
            token = _public_share_token()
        share = RecipePublicShare(recipe_id=recipe_id, token=token, created_at=now, expires_at=now + _PUBLIC_SHARE_LIFETIME)
        session.add(share)
    elif share.expires_at <= now:
        token = _public_share_token()
        while await session.scalar(select(RecipePublicShare.id).where(RecipePublicShare.token == token)):
            token = _public_share_token()
        share.token = token
        share.created_at = now
        share.expires_at = now + _PUBLIC_SHARE_LIFETIME

    await session.commit()
    return RecipePublicShareOut(url=f"{settings.public_web_url.rstrip('/')}/r/{share.token}", expires_at=share.expires_at)


@router.put("/{recipe_id}", response_model=RecipeOut)
async def update_recipe(
    recipe_id: uuid.UUID,
    body: RecipeSaveRequest,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    result = await session.execute(
        select(Recipe).where(_recipe_write_filter(household_id, recipe_id))
    )
    recipe = result.scalar_one_or_none()
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    _raise_if_locked_by_other(recipe_id, user, client_id)
    if body.expected_edit_version is not None and body.expected_edit_version != recipe.edit_version:
        raise HTTPException(status_code=409, detail={"code": "recipe_changed"})

    old_thumbnail_url = recipe.thumbnail_url
    provenance = dict(recipe.nutrition_provenance or {})
    nutrition_fields = ("kcal_per_serving", "protein_per_serving", "fat_per_serving", "carbs_per_serving")
    for field in nutrition_fields:
        incoming = getattr(body, field)
        if incoming != getattr(recipe, field):
            provenance[field] = {"status": "user" if incoming is not None else "unknown"}
    if body.total_time_minutes != recipe.total_time_minutes:
        recipe.total_time_provenance = {"status": "user" if body.total_time_minutes is not None else "unknown"}
    recipe.nutrition_provenance = provenance

    recipe.title = body.title
    recipe.servings = body.servings
    recipe.total_time_minutes = body.total_time_minutes
    recipe.kcal_per_serving = body.kcal_per_serving
    recipe.protein_per_serving = body.protein_per_serving
    recipe.fat_per_serving = body.fat_per_serving
    recipe.carbs_per_serving = body.carbs_per_serving
    recipe.nutrition_status = "complete" if all(getattr(recipe, field) is not None for field in nutrition_fields) else "incomplete" if any(getattr(recipe, field) is not None for field in nutrition_fields) else "unknown"
    recipe.thumbnail_url = body.thumbnail_url
    recipe.creator_handle = body.creator_handle
    recipe.source_url = body.source_url
    recipe.notes = body.notes
    recipe.edit_version = recipe.edit_version + 1
    components = _reconcile_component_derivatives(recipe.components or [], body.components)
    stored_components = recipe.components or []
    stored_flags = _StoredFlags(stored_components)
    stored_flags.keep_unchanged_lines(stored_components, components)
    serialized_components = []
    all_steps_unchanged = True
    has_steps = False
    has_ingredients = False
    for index, component in enumerate(components):
        value = component.model_dump()
        stored = stored_components[index] if index < len(stored_components) else {}
        ingredients_unchanged = component.ingredients == stored.get("ingredients", [])
        steps_unchanged = component.steps == stored.get("steps", [])
        all_steps_unchanged = all_steps_unchanged and steps_unchanged
        if ingredients_unchanged:
            value["ingredient_flags"] = stored.get("ingredient_flags", [])
        else:
            value["ingredient_flags"] = _merge_ingredient_flags(stored, component, stored_flags, index)
        if ingredients_unchanged and not value.get("ingredient_links"):
            value["ingredient_links"] = stored.get("ingredient_links", [])
        # Resolved ids are server-owned: keep a stored id only while its line still has the same link.
        stored_links = stored.get("ingredient_links") or []
        stored_ids = stored.get("linked_recipe_ids") or []
        value["linked_recipe_ids"] = [
            stored_ids[link_index] if link_index < len(stored_ids) and link_index < len(stored_links) and stored_links[link_index] == link else None
            for link_index, link in enumerate(value.get("ingredient_links") or [])
        ]
        value = without_self_links([value], recipe.source_url)[0]
        value["ingredient_link_kinds"] = _server_link_kinds(stored, value.get("ingredient_links") or [], recipe.source_url)
        if stored:
            value.update(_stored_component_evidence(stored, component))
        has_ingredients = has_ingredients or bool(component.ingredients)
        has_steps = has_steps or bool(component.steps)
        serialized_components.append(value)
    recipe.components = serialized_components
    sanitize_recipe(recipe)
    if not has_steps or not all_steps_unchanged:
        recipe.overview = None
    recipe.issue_codes = [
        issue for issue in (recipe.issue_codes or [])
        if not ((issue == "MISSING_INGREDIENTS" and has_ingredients)
                or (issue == "MISSING_INSTRUCTIONS" and has_steps))
    ]
    _apply_taxonomy(recipe, body.taxonomy)

    recipe.allergens_complete = components_fully_checked(recipe.components)
    if not recipe.allergens_complete:
        recipe.allergen_status = "unknown"

    await session.flush()
    await ensure_allergen_checks(session, [recipe.id])
    await queue_recipe_embedding(session, recipe)
    await session.commit()
    await session.refresh(recipe)

    if old_thumbnail_url and old_thumbnail_url != body.thumbnail_url and settings.r2_configured:
        from api.services import r2
        asyncio.create_task(asyncio.to_thread(r2.delete_image, old_thumbnail_url))

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe.id)})

    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens)


class SubstituteRequest(BaseModel):
    component: int = Field(ge=0)
    line: int = Field(ge=0)
    avoid: list[str] = Field(min_length=1, max_length=len(ALLERGENS))


class SubstituteResponse(BaseModel):
    substitute: str


@router.post("/{recipe_id}/substitutes", response_model=SubstituteResponse)
async def suggest_substitute(
    recipe_id: uuid.UUID,
    body: SubstituteRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> SubstituteResponse:
    unknown = set(body.avoid) - set(ALLERGENS)
    if unknown:
        raise HTTPException(status_code=422, detail="invalid_allergen")

    recipe = await session.scalar(
        select(Recipe).where(Recipe.id == recipe_id, or_(Recipe.author_id == user.id, _recipe_filter(household_id)))
    )
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    components = recipe.components or []
    ingredients = components[body.component].get("ingredients") or [] if body.component < len(components) else []
    if body.line >= len(ingredients):
        raise HTTPException(status_code=404, detail="Ingredient not found")

    flag = flag_at(components[body.component], body.line)
    line = analysis_text(ingredients[body.line], flag)
    try:
        substitute = await allergen_substitutes.get_substitute(session, line, body.avoid)
        await session.commit()
    except Exception as error:
        log.warning("substitute_suggestion_failed error=%s", type(error).__name__)
        report_service_failure("allergen_substitute", error=error)
        raise HTTPException(status_code=502, detail="substitute_unavailable")
    if substitute is None:
        raise HTTPException(status_code=404, detail="no_substitute")
    return SubstituteResponse(substitute=substitute)


@router.get("/{recipe_id}/source")
async def get_recipe_source_evidence(
    recipe_id: uuid.UUID,
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    recipe = await session.scalar(select(Recipe.id).where(_recipe_filter(household_id), Recipe.id == recipe_id))
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    evidence = await session.get(RecipeSourceEvidence, recipe_id)
    if evidence is None:
        return {"schema_version": 1, "evidence": [], "trace": []}
    return {"schema_version": evidence.schema_version, "evidence": evidence.evidence, "trace": evidence.trace}


@router.delete("/{recipe_id}/issues/{issue_code}", response_model=RecipeOut)
async def dismiss_recipe_issue(
    recipe_id: uuid.UUID,
    issue_code: str,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> RecipeOut:
    allowed = {"MISSING_INGREDIENTS", "MISSING_INSTRUCTIONS"}
    if issue_code not in allowed:
        raise HTTPException(status_code=422, detail="invalid_issue_code")
    recipe = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)).with_for_update())
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    recipe.issue_codes = [issue for issue in (recipe.issue_codes or []) if issue != issue_code]
    await session.commit()
    await session.refresh(recipe)
    await broadcaster.publish(get_scope_key("recipes", user.id, household_id), {"type": "recipe_changed", "id": str(recipe.id)})
    return _build_recipe_out(recipe, viewer_allergens=await _viewer_allergens(session, user, household_id))


async def _user_household_ids(session: AsyncSession, user_id: uuid.UUID) -> set[uuid.UUID]:
    result = await session.execute(
        select(HouseholdMember.household_id).where(HouseholdMember.user_id == user_id)
    )
    return {row[0] for row in result}


@router.put("/{recipe_id}/households", response_model=RecipeOut)
async def set_recipe_households(
    recipe_id: uuid.UUID,
    body: RecipeHouseholdsRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> RecipeOut:
    recipe = await session.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    member_household_ids = await _user_household_ids(session, user.id)
    is_author = recipe.author_id == user.id
    current_household_ids_result = await session.execute(
        select(recipe_households_table.c.household_id).where(recipe_households_table.c.recipe_id == recipe_id)
    )
    current_household_ids = {row[0] for row in current_household_ids_result}
    is_linked_to_own_household = bool(current_household_ids & member_household_ids)
    if not is_author and not is_linked_to_own_household:
        raise HTTPException(status_code=404, detail="Recipe not found")

    target_ids = set(body.household_ids)
    if target_ids - member_household_ids:
        raise HTTPException(status_code=403, detail="Not a member of one or more households")

    await session.execute(delete(recipe_households_table).where(recipe_households_table.c.recipe_id == recipe_id))
    for household_id in target_ids:
        await _link_recipe_to_household(session, recipe_id, household_id)

    await delete_orphan_recipes(session, [recipe_id])
    await session.flush()
    await ensure_allergen_checks(session, [recipe_id])
    await session.commit()

    # Households the recipe left need the removal too, not just the ones it joined.
    for affected_household_id in current_household_ids | target_ids:
        scope = get_scope_key("recipes", user.id, affected_household_id)
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})

    recipe = await session.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user)
    return _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens)


@router.delete("/{recipe_id}/households/{household_id}", status_code=204)
async def remove_recipe_from_household(
    recipe_id: uuid.UUID,
    household_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    membership = await session.execute(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.user_id == user.id,
        )
    )
    if membership.scalar_one_or_none() is None:
        raise HTTPException(status_code=403, detail="Not a member of this household")

    result = await session.execute(
        delete(recipe_households_table).where(
            recipe_households_table.c.recipe_id == recipe_id,
            recipe_households_table.c.household_id == household_id,
        )
    )
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Recipe not found in this household")

    await delete_orphan_recipes(session, [recipe_id])
    await session.commit()

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})


def _require_member_of(member_household_ids: set[uuid.UUID], *household_ids: uuid.UUID) -> None:
    if any(household_id not in member_household_ids for household_id in household_ids):
        raise HTTPException(status_code=403, detail="Not a member of this household")


async def _require_accessible_recipes(
    session: AsyncSession, recipe_ids: list[uuid.UUID], user_id: uuid.UUID, member_household_ids: set[uuid.UUID]
) -> None:
    in_member_household = exists(
        select(recipe_households_table.c.recipe_id).where(
            recipe_households_table.c.recipe_id == Recipe.id,
            recipe_households_table.c.household_id.in_(member_household_ids),
        )
    )
    result = await session.execute(
        select(Recipe.id).where(Recipe.id.in_(recipe_ids), or_(Recipe.author_id == user_id, in_member_household))
    )
    if {row[0] for row in result} != set(recipe_ids):
        raise HTTPException(status_code=404, detail="Recipe not found")


async def _link_recipes_to_household(session: AsyncSession, recipe_ids: list[uuid.UUID], household_id: uuid.UUID) -> None:
    added_at = datetime.utcnow()
    rows = [{"recipe_id": recipe_id, "household_id": household_id, "added_at": added_at} for recipe_id in recipe_ids]
    await session.execute(
        pg_insert(recipe_households_table).values(rows).on_conflict_do_nothing(index_elements=["recipe_id", "household_id"])
    )


async def _publish_recipes_changed(
    user_id: uuid.UUID, household_ids: set[uuid.UUID], recipe_ids: list[uuid.UUID]
) -> None:
    for household_id in household_ids:
        scope = get_scope_key("recipes", user_id, household_id)
        for recipe_id in recipe_ids:
            await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})


async def _affected_household_ids(
    session: AsyncSession, recipe_ids: list[uuid.UUID], *household_ids: uuid.UUID
) -> set[uuid.UUID]:
    household_ids_map = await _get_household_ids_map(session, recipe_ids)
    linked = {household_id for ids in household_ids_map.values() for household_id in ids}
    return linked | set(household_ids)


@router.post("/households/add", status_code=204)
async def add_recipes_to_household(
    body: RecipeHouseholdsAddRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    member_household_ids = await _user_household_ids(session, user.id)
    _require_member_of(member_household_ids, body.household_id)
    await _require_accessible_recipes(session, recipe_ids, user.id, member_household_ids)

    affected_household_ids = await _affected_household_ids(session, recipe_ids, body.household_id)
    await _link_recipes_to_household(session, recipe_ids, body.household_id)
    await session.flush()
    await ensure_allergen_checks(session, recipe_ids)
    await session.commit()

    await _publish_recipes_changed(user.id, affected_household_ids, recipe_ids)


@router.post("/households/move", status_code=204)
async def move_recipes_to_household(
    body: RecipeHouseholdsMoveRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    if body.from_household_id == body.to_household_id:
        raise HTTPException(status_code=400, detail="Source and target household are the same")

    recipe_ids = list(dict.fromkeys(body.recipe_ids))
    member_household_ids = await _user_household_ids(session, user.id)
    _require_member_of(member_household_ids, body.from_household_id, body.to_household_id)
    await _require_accessible_recipes(session, recipe_ids, user.id, member_household_ids)

    affected_household_ids = await _affected_household_ids(
        session, recipe_ids, body.from_household_id, body.to_household_id
    )
    await _link_recipes_to_household(session, recipe_ids, body.to_household_id)
    # Meal-plan entries in the source household are intentionally kept.
    await session.execute(
        delete(recipe_households_table).where(
            recipe_households_table.c.recipe_id.in_(recipe_ids),
            recipe_households_table.c.household_id == body.from_household_id,
        )
    )
    await session.flush()
    await ensure_allergen_checks(session, recipe_ids)
    await session.commit()

    await _publish_recipes_changed(user.id, affected_household_ids, recipe_ids)


@router.get("/{recipe_id}/related", response_model=list[RecipeOut])
async def list_related_recipes(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    related_ids = select(recipe_related_recipes_table.c.related_recipe_id).where(
        recipe_related_recipes_table.c.recipe_id == recipe_id
    ).union(select(recipe_related_recipes_table.c.recipe_id).where(
        recipe_related_recipes_table.c.related_recipe_id == recipe_id
    ))
    recipes = list((await session.scalars(
        select(Recipe).where(_recipe_filter(household_id), Recipe.id.in_(related_ids))
    )).all())
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [r.id for r in recipes])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in recipes]


@router.put("/{recipe_id}/related", response_model=list[RecipeOut])
async def set_related_recipes(
    recipe_id: uuid.UUID,
    body: RelatedRecipeRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> list[RecipeOut]:
    source = await session.scalar(select(Recipe).where(_recipe_write_filter(household_id, recipe_id)))
    if source is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    target_ids = set(body.recipe_ids)
    if recipe_id in target_ids:
        raise HTTPException(status_code=422, detail="recipe_cannot_relate_to_itself")
    targets = list((await session.scalars(select(Recipe).where(_recipe_filter(household_id), Recipe.id.in_(target_ids)))).all())
    if len(targets) != len(target_ids):
        raise HTTPException(status_code=404, detail="Related recipe not found")
    await session.execute(delete(recipe_related_recipes_table).where(
        (recipe_related_recipes_table.c.recipe_id == recipe_id) |
        (recipe_related_recipes_table.c.related_recipe_id == recipe_id)
    ))
    await add_related_recipes(session, recipe_id, [target.id for target in targets])
    await session.commit()
    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})
    favourite_ids = await _get_favourite_ids(session, user.id)
    household_ids_map = await _get_household_ids_map(session, [t.id for t in targets])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in targets]


@router.post("/{recipe_id}/linked-recipes", response_model=LinkedRecipeImportOut)
async def import_linked_recipe_route(
    recipe_id: uuid.UUID,
    body: LinkedRecipeImportRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> LinkedRecipeImportOut:
    authored_personal = and_(Recipe.author_id == user.id, ~exists(
        select(recipe_households_table.c.recipe_id).where(recipe_households_table.c.recipe_id == Recipe.id)
    ))
    parent = await session.scalar(
        select(Recipe).where(Recipe.id == recipe_id, or_(_recipe_filter(household_id), authored_personal)).with_for_update()
    )
    if parent is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    in_household = bool(await session.scalar(select(exists(select(recipe_households_table.c.recipe_id).where(
        recipe_households_table.c.recipe_id == parent.id, recipe_households_table.c.household_id == household_id,
    )))))
    import_household_id = household_id if in_household else None

    url = normalize_link(body.url)
    if url is None or url == normalize_link(parent.source_url) or url not in recipe_link_urls(parent.components or [], parent.source_url):
        raise HTTPException(status_code=422, detail="url_not_linked_by_recipe")

    linked_recipe_id, job_id = await import_linked_recipe(
        session, parent, user_id=user.id, household_id=import_household_id, url=url,
    )
    await session.commit()

    if linked_recipe_id is not None:
        scope = get_scope_key("recipes", user.id, household_id)
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})
    return LinkedRecipeImportOut(recipe_id=linked_recipe_id, job_id=job_id)


@router.post("/{recipe_id}/favourite")
async def toggle_favourite(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
) -> dict:
    result = await session.execute(
        select(Recipe).where(_recipe_filter(household_id), Recipe.id == recipe_id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=404, detail="Recipe not found")

    existing = await session.execute(
        select(user_recipe_favourites_table).where(
            and_(
                user_recipe_favourites_table.c.user_id == user.id,
                user_recipe_favourites_table.c.recipe_id == recipe_id,
            )
        )
    )
    if existing.one_or_none() is not None:
        await session.execute(
            delete(user_recipe_favourites_table).where(
                and_(
                    user_recipe_favourites_table.c.user_id == user.id,
                    user_recipe_favourites_table.c.recipe_id == recipe_id,
                )
            )
        )
        is_favourite = False
    else:
        await session.execute(
            insert(user_recipe_favourites_table).values(user_id=user.id, recipe_id=recipe_id)
        )
        is_favourite = True

    await session.commit()
    return {"is_favourite": is_favourite}


@router.delete("/{recipe_id}", status_code=204)
async def delete_recipe(
    recipe_id: uuid.UUID,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    recipe = await session.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    if recipe.author_id != user.id:
        raise HTTPException(status_code=403, detail="Only the author can delete this recipe everywhere")

    household_ids_result = await session.execute(
        select(recipe_households_table.c.household_id).where(recipe_households_table.c.recipe_id == recipe_id)
    )
    affected_household_ids = [row[0] for row in household_ids_result]

    thumbnail_url = recipe.thumbnail_url
    await session.delete(recipe)
    await session.commit()

    for household_id in affected_household_ids:
        scope = get_scope_key("recipes", user.id, household_id)
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})

    if thumbnail_url and settings.r2_configured:
        from api.services import r2
        asyncio.create_task(asyncio.to_thread(r2.delete_image, thumbnail_url))
