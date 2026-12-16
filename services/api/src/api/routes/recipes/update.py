import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, RecipeOut, RecipeSaveRequest, SaveComponent
from api.routes.context import get_active_household_id, get_scope_key
from api.services import ai_consent
from api.services import variant_rebuild
from api.services.embeddings import queue_recipe_embedding
from api.services.ingredient_conversions import US_CUP_ML, CupConversion, cup_ml_for_source
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnail
from api.services.allergen_keys import EMPTY_FLAG, analysis_text, check_key, components_fully_checked
from api.services.allergen_rechecks import ensure_allergen_checks
from api.services.linked_recipes import preserved_external_urls, with_link_kinds, without_self_links
from api.services.text_sanitizing import sanitize_recipe
from api.users import User, current_active_user
from api.routes.recipes.common import (
    _apply_taxonomy,
    _raise_if_locked_by_other,
    _recipe_write_filter,
    _viewer_allergens,
)
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map

router = APIRouter()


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


def _substitution_only_components(stored_components: list[dict], new_components: list[SaveComponent]) -> set[int]:
    # A swap or undo rewrites the affected lines in every variant on the client, so its variants stay valid.
    return {
        index for index, component in enumerate(new_components)
        if index < len(stored_components)
        and component.ingredients != stored_components[index].get("ingredients", [])
        and _only_substitution_toggles(component, stored_components[index])
    }


async def _cup_conversions_for_save(
    stored_components: list[dict], new_components: list[SaveComponent],
) -> dict[str, CupConversion]:
    """Table-only (no AI) cup conversions for the lines this save will convert again."""
    skip = _substitution_only_components(stored_components, new_components)
    lines = [
        line for index, component in enumerate(new_components) if index not in skip
        for line in variant_rebuild.changed_cup_lines(
            stored_components[index] if index < len(stored_components) else {}, component,
        )
    ]
    return await variant_rebuild.resolve_cup_conversions(lines, allow_llm=False) if lines else {}


def _reconcile_component_derivatives(
    stored_components: list[dict],
    new_components: list[SaveComponent],
    *,
    cup_conversions: dict[str, CupConversion] | None = None,
    cup_ml: Decimal = US_CUP_ML,
    cup_misses: dict[str, str] | None = None,
) -> list[SaveComponent]:
    """Rebuild each component's unit variants per line: unchanged text keeps its stored variant, the rest is converted.

    Cup ingredients missing from `cup_conversions` are added to `cup_misses` as {normalised name: line}."""
    substitution_only = _substitution_only_components(stored_components, new_components)
    result: list[SaveComponent] = []
    for index, component in enumerate(new_components):
        stored = stored_components[index] if index < len(stored_components) else None
        if stored is None:
            updates: dict[str, object] = {"step_ingredient_line": None, "step_ingredient_component": None}
            stored = {}
        else:
            updates = {}
            if not _step_anchors_still_valid(index, component, stored_components, new_components):
                updates["step_ingredient_line"] = None
                updates["step_ingredient_component"] = None

        # A pasted "(120 ml)" bracket becomes data here; the line keeps only its clean text.
        lines, shopping_lines, equivalents = variant_rebuild.resolve_equivalents(stored, component, cup_ml)
        updates.update({"ingredients": lines, "stated_equivalents": equivalents})
        if shopping_lines is not None:
            updates["shopping_list_ingredients"] = shopping_lines
        component = component.model_copy(update={"ingredients": lines})

        if index in substitution_only:
            updates.update({field: getattr(component, field) for field in variant_rebuild.INGREDIENT_FIELDS})
            updates[variant_rebuild.ORIGINAL_CONVERSIONS_FIELD] = variant_rebuild.original_conversions(
                component.metric_ingredient_conversions or [], equivalents,
            )
        else:
            fields, misses = variant_rebuild.rebuild_ingredients(stored, lines, cup_conversions, cup_ml, equivalents)
            updates.update(fields)
            if cup_misses is not None:
                for name, line in misses.items():
                    cup_misses.setdefault(name, line)
            # Editing a swapped line replaces the swap: it is converted fresh and loses its "undo".
            edited_swaps = variant_rebuild.edited_swapped_lines(stored, component)
            if edited_swaps:
                updates["ingredient_flags"] = [
                    flag.model_copy(update={
                        "substitute_applied": False, "original_display": None,
                        "original_values": None, "original_conversions": None,
                    }) if line_index in edited_swaps else flag
                    for line_index, flag in enumerate(component.ingredient_flags or [])
                ]
        updates.update(variant_rebuild.rebuild_steps(stored, component.steps))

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


@router.put("/{recipe_id}", response_model=RecipeOut)
async def update_recipe(
    recipe_id: uuid.UUID,
    body: RecipeSaveRequest,
    client_id: str | None = Header(default=None, alias="X-Carrot-Client-Id"),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
    request: Request = None,  # type: ignore[assignment]  # injected by FastAPI; optional for direct calls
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
    stored_components = recipe.components or []
    cup_misses: dict[str, str] = {}
    components = _reconcile_component_derivatives(
        stored_components, body.components,
        cup_conversions=await _cup_conversions_for_save(stored_components, body.components),
        cup_ml=cup_ml_for_source(body.source_url), cup_misses=cup_misses,
    )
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

    if old_thumbnail_url != body.thumbnail_url:
        await delete_unreferenced_thumbnail(session, old_thumbnail_url)

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe.id)})
    if not cup_misses or await ai_consent.user_allows_ai(session, user.id, request):
        variant_rebuild.schedule_cup_lookup(recipe.id, scope, list(cup_misses.values()))

    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user, household_id)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens))
