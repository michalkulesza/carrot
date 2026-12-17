import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.broadcaster import broadcaster
from api.database import get_async_session
from api.models import LinkedRecipeImportOut, LinkedRecipeImportRequest, Recipe, recipe_households_table
from api.routes.context import get_active_household_id, get_scope_key
from api.services.linked_recipes import import_linked_recipe, normalize_link, recipe_link_urls
from api.services import ai_consent
from api.showcase_limits import IMPORT_BUCKET
from api.user_limits import IMPORTS, user_quota
from api.users import User, current_active_user
from api.services.recipe_queries import _recipe_filter

router = APIRouter()


@router.post("/{recipe_id}/linked-recipes", response_model=LinkedRecipeImportOut, dependencies=[Depends(ai_consent.require_ai_consent), Depends(user_quota(IMPORTS, IMPORT_BUCKET))])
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
