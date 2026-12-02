"""Seed the cup-conversion tables and backfill recipes once per seed version, in the background."""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy import text

from api.database import engine
from api.services import fdc_seed
from api.services.monitoring import report_service_failure
from api.services.unit_variant_backfill import backfill_unit_variants

log = logging.getLogger(__name__)

_LOCK_KEY = "conversion_bootstrap"
_STATE_KEY = "seed_digest"
_TABLE_WAIT_SECONDS = 5
_TABLE_WAIT_ATTEMPTS = 60


async def _tables_ready(connection) -> bool:
    result = await connection.execute(text(
        "SELECT to_regclass('fdc_foods') IS NOT NULL AND to_regclass('ingredient_conversions') IS NOT NULL "
        "AND to_regclass('conversion_seed_state') IS NOT NULL"
    ))
    return bool(result.scalar_one())


async def _wait_for_tables(connection) -> None:
    for _ in range(_TABLE_WAIT_ATTEMPTS):
        if await _tables_ready(connection):
            return
        await asyncio.sleep(_TABLE_WAIT_SECONDS)
    raise RuntimeError("conversion tables were not created")


async def _needs_full_seed(connection) -> bool:
    result = await connection.execute(text(
        "SELECT NOT EXISTS (SELECT 1 FROM fdc_foods) OR NOT EXISTS (SELECT 1 FROM ingredient_conversions)"
    ))
    return bool(result.scalar_one())


async def _stored_digest(connection) -> str | None:
    result = await connection.execute(
        text("SELECT value FROM conversion_seed_state WHERE key = :key"), {"key": _STATE_KEY},
    )
    return result.scalar_one_or_none()


async def _store_digest(connection, digest: str) -> None:
    await connection.execute(
        text(
            "INSERT INTO conversion_seed_state (key, value, updated_at) VALUES (:key, :value, now() AT TIME ZONE 'utc') "
            "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at"
        ),
        {"key": _STATE_KEY, "value": digest},
    )
    await connection.commit()


async def bootstrap_conversions() -> None:
    """Full seed when the tables are empty, curated-only upsert when the seed file changed, else nothing."""
    try:
        async with engine.connect() as connection:
            await _wait_for_tables(connection)
            await connection.commit()
            locked = (await connection.execute(
                text("SELECT pg_try_advisory_lock(hashtext(:key))"), {"key": _LOCK_KEY},
            )).scalar_one()
            await connection.commit()
            if not locked:
                return
            try:
                digest = fdc_seed.seed_digest()
                full_seed = await _needs_full_seed(connection)
                if not full_seed and await _stored_digest(connection) == digest:
                    return
                await connection.commit()

                if full_seed:
                    log.info("Conversion tables empty: seeding SR Legacy and curated conversions")
                    await fdc_seed.seed_from_release()
                else:
                    log.info("Curated conversion seed changed: upserting curated conversions")
                    await fdc_seed.seed_curated_conversions()
                updated = await backfill_unit_variants()
                await _store_digest(connection, digest)
                log.info("Conversion bootstrap finished, %d recipes updated", updated)
            finally:
                await connection.execute(text("SELECT pg_advisory_unlock(hashtext(:key))"), {"key": _LOCK_KEY})
                await connection.commit()
    except Exception as error:
        log.exception("Conversion bootstrap failed")
        report_service_failure("conversion_bootstrap", error=error)
