from __future__ import annotations

import argparse
import asyncio
import uuid

import api.users
from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.database import async_session_maker
from api.models import Recipe, RecipeAllergenCheck
from api.services.allergen_rechecks import (
    PENDING,
    RUNNING,
    ensure_allergen_checks,
    avoiding_recipe_ids,
)

FIRST_RECIPE_ID = uuid.UUID(int=0)


async def _unchecked_recipe_ids_after(session: AsyncSession, after_id: uuid.UUID, limit: int) -> list[uuid.UUID]:
    in_flight = exists().where(
        RecipeAllergenCheck.recipe_id == Recipe.id,
        RecipeAllergenCheck.status.in_([PENDING, RUNNING]),
    )
    return list((await session.scalars(
        select(Recipe.id)
        .where(Recipe.allergens_complete.is_(False), Recipe.id > after_id, ~in_flight)
        .order_by(Recipe.id)
        .limit(limit)
    )).all())


async def queue_first_batch_with_work(batch_size: int) -> int:
    """Walks batches by id, skipping recipes whose audience avoids nothing, until one batch queues a check."""
    after_id = FIRST_RECIPE_ID
    async with async_session_maker() as session:
        while recipe_ids := await _unchecked_recipe_ids_after(session, after_id, batch_size):
            after_id = recipe_ids[-1]
            queued = await ensure_allergen_checks(session, recipe_ids)
            await session.commit()
            if queued:
                return queued
    return 0


async def find_recipes_to_queue(batch_size: int) -> list[uuid.UUID]:
    """Read-only counterpart of queue_first_batch_with_work that scans every recipe that would be queued."""
    wanted: list[uuid.UUID] = []
    after_id = FIRST_RECIPE_ID
    async with async_session_maker() as session:
        while recipe_ids := await _unchecked_recipe_ids_after(session, after_id, batch_size):
            after_id = recipe_ids[-1]
            avoiding = await avoiding_recipe_ids(session, recipe_ids)
            wanted.extend(recipe_id for recipe_id in recipe_ids if recipe_id in avoiding)
    return wanted


async def main() -> None:
    parser = argparse.ArgumentParser(description="Queue allergen checks for existing recipes whose audience avoids something.")
    parser.add_argument("--batch-size", type=int, default=100)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    batch_size = max(1, args.batch_size)

    if args.dry_run:
        recipe_ids = await find_recipes_to_queue(batch_size)
        for recipe_id in recipe_ids:
            print(f"would_queue={recipe_id}")
        print(f"would_queue_total={len(recipe_ids)}")
        return

    print(f"queued={await queue_first_batch_with_work(batch_size)}")


if __name__ == "__main__":
    asyncio.run(main())
