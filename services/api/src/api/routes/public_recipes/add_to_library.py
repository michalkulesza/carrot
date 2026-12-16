import copy

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import get_async_session
from api.models import (
    HouseholdMember,
    PublicRecipeLibraryAddRequest,
    Recipe,
    RecipeOut,
    RecipePublicShareLibraryAddition,
)
from api.routes.public_recipes.common import _active_share
from api.services import ai_consent
from api.services.allergen_rechecks import active_allergens_for, ensure_allergen_checks
from api.services.embeddings import queue_recipe_embedding
from api.services.recipe_queries import _build_recipe_out, _get_household_ids_map, _link_recipe_to_household
from api.users import User, current_active_user

router = APIRouter()


@router.post("/{token}/add-to-library", response_model=RecipeOut)
async def add_public_recipe_to_library(
    token: str,
    body: PublicRecipeLibraryAddRequest,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> RecipeOut:
    share, source = await _active_share(session, token, lock=True)
    addition = await session.scalar(select(RecipePublicShareLibraryAddition).where(
        RecipePublicShareLibraryAddition.public_share_id == share.id,
        RecipePublicShareLibraryAddition.user_id == user.id,
    ))
    if addition is not None:
        recipe = await session.get(Recipe, addition.recipe_id)
        if recipe is not None:
            household_ids_map = await _get_household_ids_map(session, [recipe.id])
            viewer_allergens = await active_allergens_for(session, user.id, user.active_household_id)
            return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=household_ids_map.get(recipe.id), viewer_allergens=viewer_allergens))

    membership = await session.scalar(select(HouseholdMember).where(
        HouseholdMember.household_id == body.household_id,
        HouseholdMember.user_id == user.id,
    ))
    if membership is None:
        raise HTTPException(status_code=403, detail="Not a member of that household")

    recipe = Recipe(
        author_id=user.id, title=source.title,
        servings=source.servings, total_time_minutes=source.total_time_minutes,
        kcal_per_serving=source.kcal_per_serving, protein_per_serving=source.protein_per_serving,
        fat_per_serving=source.fat_per_serving, carbs_per_serving=source.carbs_per_serving,
        nutrition_provenance=copy.deepcopy(source.nutrition_provenance),
        nutrition_status=source.nutrition_status,
        total_time_provenance=copy.deepcopy(source.total_time_provenance),
        allergen_status=source.allergen_status,
        allergens_complete=source.allergens_complete,
        overview=source.overview, source_notes=source.source_notes,
        thumbnail_url=source.thumbnail_url, creator_handle=None, source_url=source.source_url,
        notes=None, components=copy.deepcopy(source.components),
    )
    recipe.set_taxonomy(source.taxonomy)
    recipe.taxonomy_version = source.taxonomy_version
    session.add(recipe)
    await session.flush()
    await _link_recipe_to_household(session, recipe.id, body.household_id)
    session.add(RecipePublicShareLibraryAddition(public_share_id=share.id, user_id=user.id, recipe_id=recipe.id))
    await ensure_allergen_checks(session, [recipe.id])
    await queue_recipe_embedding(session, recipe)
    await session.commit()
    await session.refresh(recipe)
    viewer_allergens = await active_allergens_for(session, user.id, body.household_id)
    return await ai_consent.mask_recipe(session, _build_recipe_out(recipe, household_ids=[body.household_id], viewer_allergens=viewer_allergens))
