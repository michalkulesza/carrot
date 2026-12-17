import asyncio
import logging
import uuid

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from api.config import settings
from api.database import get_async_session
from api.models import Recipe, RecipeEmbedding, RecipeOut
from api.routes.context import get_active_household_id
from api.services import ai_consent
from api.services.embeddings import _vector_literal, generate_embedding
from api.services.monitoring import report_service_failure
from api.showcase_limits import AI_BUCKET
from api.user_limits import SEARCH, user_quota
from api.users import User, current_active_user
from api.services.recipe_queries import (
    _build_recipe_out,
    _get_household_ids_map,
    _not_awaiting_children,
    _recipe_filter,
)
from api.routes.recipes.common import _get_favourite_ids, _viewer_allergens

router = APIRouter()
log = logging.getLogger(__name__)


@router.get("/search", response_model=list[RecipeOut], dependencies=[Depends(user_quota(SEARCH, AI_BUCKET))])
async def search_recipes(
    q: str = Query(min_length=3, max_length=300),
    limit: int | None = Query(default=None, ge=1, le=20),
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
    household_id: uuid.UUID = Depends(get_active_household_id),
    request: Request = None,  # type: ignore[assignment]  # injected by FastAPI
) -> list[RecipeOut]:
    query = q.strip()
    if len(query) < 3 or not settings.semantic_search_enabled:
        return []
    if not await ai_consent.user_allows_ai(session, user.id, request):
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
        return await ai_consent.mask_recipes(session, [_build_recipe_out(recipe, favourite_ids, household_ids_map.get(recipe.id), viewer_allergens) for recipe in recipes])
    except Exception as error:
        log.warning("semantic_search_failed query_length=%d error=%s", len(query), type(error).__name__)
        report_service_failure("semantic_search", error=error)
        return []
