import asyncio
import logging

from sqlalchemy import text

from api.database import Base, engine, initialize_vector_schema, lock_schema_changes
from api.services.conversion_bootstrap import bootstrap_conversions
from api.services.import_worker import run
from api.services.monitoring import init_sentry
from api.services.taxonomy_migration import add_taxonomy_columns

logging.basicConfig(level=logging.INFO)
logging.getLogger("api.services.transcription").setLevel(logging.DEBUG)


async def main() -> None:
    init_sentry()
    async with engine.begin() as connection:
        await lock_schema_changes(connection)
        await connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await connection.run_sync(Base.metadata.create_all)
        await initialize_vector_schema(connection)
        await connection.execute(text("ALTER TABLE recipe_embeddings ADD COLUMN IF NOT EXISTS dimensions INTEGER NOT NULL DEFAULT 768"))
        await connection.execute(text("ALTER TABLE recipe_embeddings ADD COLUMN IF NOT EXISTS document_version VARCHAR(30) NOT NULL DEFAULT 'v1'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS issue_codes JSON NOT NULL DEFAULT '[]'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS nutrition_provenance JSON NOT NULL DEFAULT '{}'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS nutrition_status VARCHAR(20) NOT NULL DEFAULT 'unknown'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS total_time_provenance JSON NOT NULL DEFAULT '{\"status\":\"unknown\"}'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS allergen_status VARCHAR(20) NOT NULL DEFAULT 'unknown'"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS allergens_complete BOOLEAN NOT NULL DEFAULT FALSE"))
        await connection.execute(text("ALTER TABLE recipe_allergen_checks ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0"))
        await connection.execute(text("ALTER TABLE recipe_allergen_checks ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMP"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS overview TEXT"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS edit_version INTEGER NOT NULL DEFAULT 1"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS source_title TEXT"))
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS title_evidence JSON NOT NULL DEFAULT '[]'"))
        await add_taxonomy_columns(connection)
        await connection.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS failure_stage VARCHAR(32)"))
        await connection.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS outcome VARCHAR(20)"))
        await connection.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS entry_point VARCHAR(20)"))
        await connection.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS progress_step VARCHAR(32)"))
        await connection.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS ai_consent BOOLEAN"))
    bootstrap = asyncio.create_task(bootstrap_conversions())
    try:
        await run()
    finally:
        bootstrap.cancel()


if __name__ == "__main__":
    asyncio.run(main())
