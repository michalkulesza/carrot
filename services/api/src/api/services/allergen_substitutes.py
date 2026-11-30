import logging

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import async_session_maker
from api.models import AllergenSubstituteCache
from api.services import gemini as gemini_svc
from api.services.monitoring import report_service_failure

log = logging.getLogger(__name__)


def cache_keys(line: str, avoid: list[str]) -> tuple[str, str]:
    return " ".join(line.casefold().split()), ",".join(sorted(set(avoid)))


async def get_substitute(session: AsyncSession, line: str, avoid: list[str]) -> str | None:
    line_key, avoid_key = cache_keys(line, avoid)
    cached = await session.get(AllergenSubstituteCache, (line_key, avoid_key))
    if cached is not None:
        return cached.substitute

    substitute = await gemini_svc.suggest_allergen_substitute(line, sorted(set(avoid)))
    if substitute is None:
        return None

    await session.execute(
        pg_insert(AllergenSubstituteCache)
        .values(line_key=line_key, avoid_key=avoid_key, substitute=substitute)
        .on_conflict_do_nothing(index_elements=["line_key", "avoid_key"])
    )
    return substitute


async def apply_auto_substitutes(extraction, active_allergens: frozenset[str]) -> int:
    """Set `substitute` on lines whose allergens intersect the active set; a failed line stays unswapped."""
    applied = 0
    for component in extraction.components:
        for ingredient in component.ingredients:
            avoid = sorted(set(ingredient.allergens or []) & active_allergens)
            if not avoid:
                continue
            line = " ".join(part for part in (
                ingredient.qty, ingredient.unit.value if ingredient.unit else None, ingredient.name,
            ) if part)
            try:
                async with async_session_maker() as session:
                    ingredient.substitute = await get_substitute(session, line, avoid)
                    await session.commit()
            except Exception as error:
                log.warning("Auto-substitute failed (%s); leaving the line unswapped", type(error).__name__)
                report_service_failure("allergen_auto_substitute", error=error)
                continue
            applied += ingredient.substitute is not None
    return applied

