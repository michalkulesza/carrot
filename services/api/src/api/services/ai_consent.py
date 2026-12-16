"""Every rule about the user's Google Gemini consent (`user_preferences.ai_consent`).

`null` = not asked, `true` = agreed, `false` = declined. Clients that send `X-Carrot-AI-Consent: required`
(new mobile builds, the share extension) treat `null` as no consent; older builds and web do not, so for them
only an explicit `false` blocks. Background work never sees a request, so only `false` blocks it.
"""

import logging
import uuid

from fastapi import Depends, HTTPException, Request
from sqlalchemy import exists, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import async_session_maker, get_async_session
from api.models import Recipe, UserPreferences
from api.users import SHOWCASE_EMAIL, User, current_active_user

log = logging.getLogger(__name__)

AI_CONSENT_HEADER = "X-Carrot-AI-Consent"
AI_CONSENT_REQUIRED = "ai_consent_required"


def requires_explicit_consent(request: Request | None) -> bool:
    """True when the client opted in to strict mode, where an unanswered question counts as no consent."""
    headers = getattr(request, "headers", None)
    return headers is not None and headers.get(AI_CONSENT_HEADER, "").strip().lower() == "required"


def is_allowed(consent: bool | None, *, explicit: bool) -> bool:
    return consent is True or (consent is None and not explicit)


async def user_consent(session: AsyncSession, user_id: uuid.UUID | None) -> bool | None:
    if user_id is None:
        return None
    return await session.scalar(select(UserPreferences.ai_consent).where(UserPreferences.user_id == user_id))


async def user_allows_ai(session: AsyncSession, user_id: uuid.UUID, request: Request | None) -> bool:
    """For a user-initiated request: honours the strict header."""
    return is_allowed(await user_consent(session, user_id), explicit=requires_explicit_consent(request))


async def require_ai_consent(
    request: Request,
    user: User = Depends(current_active_user),
    session: AsyncSession = Depends(get_async_session),
) -> None:
    """Route dependency: 403 `ai_consent_required` unless the user allows AI. List it before quota dependencies."""
    if not await user_allows_ai(session, user.id, request):
        raise HTTPException(status_code=403, detail=AI_CONSENT_REQUIRED)


async def owner_allows_ai(session: AsyncSession, user_id: uuid.UUID | None) -> bool:
    """For background work: only an explicit decline blocks."""
    return await user_consent(session, user_id) is not False


async def recipe_owner_allows_ai(session: AsyncSession, recipe_id: uuid.UUID) -> bool:
    """The recipe's author decides; a recipe without an author counts as allowed."""
    author_id = await session.scalar(select(Recipe.author_id).where(Recipe.id == recipe_id))
    return await owner_allows_ai(session, author_id)


def user_allows_ai_sql(user_id_column):
    """SQL condition for worker queries: the user (a column of the outer query) has not declined."""
    return ~exists().where(UserPreferences.user_id == user_id_column, UserPreferences.ai_consent.is_(False))


def recipe_owner_allows_ai_sql(recipe_id_column):
    """SQL condition for worker queries: the recipe's author (found from a recipe id column) has not declined."""
    return ~exists().where(
        Recipe.id == recipe_id_column,
        UserPreferences.user_id == Recipe.author_id,
        UserPreferences.ai_consent.is_(False),
    )


HELD_STATUS = "uncertain"  # shown instead of "checking" while the author's AI check is held back


async def declined_recipe_ids(session: AsyncSession, recipe_ids: list[uuid.UUID]) -> set[uuid.UUID]:
    """Of `recipe_ids`, the recipes whose author declined AI (one query)."""
    rows = await session.scalars(
        select(Recipe.id)
        .join(UserPreferences, UserPreferences.user_id == Recipe.author_id)
        .where(Recipe.id.in_(recipe_ids), UserPreferences.ai_consent.is_(False))
    )
    return set(rows.all())


async def mask_recipes(session: AsyncSession, outs: list) -> list:
    """Read-time only: a stored "checking" whose author declined AI is returned as "uncertain" (never "unknown").

    The check is held until the author agrees, so "checking" would never end. One query, and only when needed.
    """
    checking = [out for out in outs if getattr(out, "allergen_status", None) == "checking"]
    if checking:
        held = await declined_recipe_ids(session, [out.id for out in checking])
        for out in checking:
            if out.id in held:
                out.allergen_status = HELD_STATUS
    return outs


async def mask_recipe(session: AsyncSession, out):
    return (await mask_recipes(session, [out]))[0]


async def mask_entries(session: AsyncSession, entries: list) -> list:
    """`mask_recipes` for outputs that embed a recipe (meal plan entries)."""
    await mask_recipes(session, [entry.recipe for entry in entries])
    return entries


async def display_allergen_status(session: AsyncSession, recipe: Recipe) -> str:
    status = recipe.allergen_status or "unknown"
    if status == "checking" and await declined_recipe_ids(session, [recipe.id]):
        return HELD_STATUS
    return status


async def reset_showcase_consent(user_id: uuid.UUID) -> None:
    """Demo visitors share one account; each must be asked again. Never raises, so it can't break a login."""
    try:
        async with async_session_maker() as session:
            await session.execute(update(UserPreferences).where(UserPreferences.user_id == user_id).values(ai_consent=None))
            await session.commit()
    except Exception as error:
        log.warning("Could not reset showcase AI consent (%s)", type(error).__name__)


async def reset_showcase_consent_on_login(user: User) -> None:
    if user.email == SHOWCASE_EMAIL:
        await reset_showcase_consent(user.id)
