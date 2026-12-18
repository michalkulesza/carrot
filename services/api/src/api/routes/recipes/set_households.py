import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import Recipe, RecipeHouseholdsRequest, RecipeOut, recipe_households_table
from api.routes.context import get_scope_key
from api.services import push as push_svc
from api.services.orphan_cleanup import delete_orphan_recipes
from api.services.thumbnail_cleanup import delete_unreferenced_thumbnails
from api.services import ai_consent
from api.services.allergen_rechecks import ensure_allergen_checks
from api.users import User, current_active_user
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _link_recipe_to_household
from api.routes.recipes.common import _user_household_ids, _viewer_allergens

router = APIRouter()


@router.put("/{recipe_id}/households", response_model=RecipeOut)
async def set_recipe_households(
    recipe_id: uuid.UUID,
    body: RecipeHouseholdsRequest,
    background_tasks: BackgroundTasks,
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

    # Links to households the caller isn't a member of belong to someone else: leave them alone.
    removed_ids = (current_household_ids & member_household_ids) - target_ids
    if removed_ids:
        await session.execute(
            delete(recipe_households_table).where(
                recipe_households_table.c.recipe_id == recipe_id,
                recipe_households_table.c.household_id.in_(removed_ids),
            )
        )
    for household_id in target_ids - current_household_ids:
        await _link_recipe_to_household(session, recipe_id, household_id)

    thumbnail_urls = await delete_orphan_recipes(session, [recipe_id])
    await session.flush()
    await ensure_allergen_checks(session, [recipe_id])
    await session.commit()

    newly_added = target_ids - current_household_ids
    if newly_added:
        background_tasks.add_task(
            push_svc.notify_household_recipe_added_in_background,
            actor_id=user.id,
            household_ids=sorted(newly_added),
            recipe_id=recipe_id,
        )

    # Households the recipe left need the removal too, not just the ones it joined.
    for affected_household_id in removed_ids | target_ids:
        scope = get_scope_key("recipes", user.id, affected_household_id)
        await broadcaster.publish(scope, {"type": "recipe_changed", "id": str(recipe_id)})

    # Before the 404 below, which is also the answer when this request orphaned the recipe.
    await delete_unreferenced_thumbnails(session, thumbnail_urls)

    recipe = await session.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(status_code=404, detail="Recipe not found")
    household_ids_map = await _get_household_ids_map(session, [recipe.id])
    viewer_allergens = await _viewer_allergens(session, user)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens))
