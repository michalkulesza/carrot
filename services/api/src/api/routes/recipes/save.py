import uuid

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, RecipeOut, RecipeSaveRequest
from api.routes.context import get_active_household_id, get_scope_key
from api.services import push as push_svc
from api.services import ai_consent
from api.services.embeddings import queue_recipe_embedding
from api.services.allergen_keys import components_fully_checked
from api.services.allergen_rechecks import ensure_allergen_checks
from api.services.linked_recipes import without_self_links
from api.services.text_sanitizing import sanitize_recipe
from api.users import User, current_active_user
from api.routes.recipes.common import _apply_taxonomy, _viewer_allergens
from api.services.recipe_queries import _build_recipe_out, _link_recipe_to_household

router = APIRouter()


@router.post("", response_model=RecipeOut, status_code=201)
async def save_recipe(
    body: RecipeSaveRequest,
    background_tasks: BackgroundTasks,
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

    background_tasks.add_task(
        push_svc.notify_household_recipe_added_in_background,
        actor_id=user.id,
        household_ids=[household_id],
        recipe_id=recipe.id,
        recipe_title=recipe.title,
    )

    scope = get_scope_key("recipes", user.id, household_id)
    await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe.id)})

    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=[household_id], viewer_allergens=await _viewer_allergens(session, user, household_id)))
