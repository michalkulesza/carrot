import asyncio
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text
from fastapi_users.exceptions import UserAlreadyExists

from api.config import settings
from api.database import Base, async_session_maker, engine, initialize_vector_schema, lock_schema_changes
from api.import_event_notifier import import_event_notifier
from api.logging_config import configure_logging
from api.single_worker import ensure_single_worker
from api.services.apple_pending_logins import run_cleanup as run_apple_pending_cleanup
from api.services.monitoring import init_sentry
from api.services.shopping_event_backfill import run_automatic_backfill as run_shopping_events_backfill
from api.services.stated_equivalent_backfill import run_automatic_backfill
from api.services.taxonomy_migration import add_taxonomy_columns, run_taxonomy_migration
from api.routes.auth import router as auth_verify_router
from api.routes.events import router as events_router
from api.routes.export import router as export_router
from api.routes.apple import router as apple_auth_router
from api.routes.google_auth import router as google_auth_router
from api.routes.google_nonce import router as google_nonce_router
from api.routes.households import router as households_router
from api.routes.images import router as images_router
from api.routes.live_activity import router as live_activity_router
from api.routes.imports import devices_router, router as imports_router
from api.routes.meal_plan import router as meal_plan_router
from api.routes.preferences import router as preferences_router
from api.routes.proxy import router as proxy_router
from api.routes.recipes import router as recipes_router
from api.routes.public_recipes import router as public_recipes_router
from api.routes.shopping_list import router as shopping_list_router
from api.routes.shopping_list_buy_again import router as shopping_list_buy_again_router
from api.routes.signup import router as signup_router
from api.routes.tags import router as tags_router
from api.routes.users import router as users_router
from api import showcase
from api.auth_cookie import AuthCookieRenewalMiddleware
from api.body_limit import BodySizeLimitMiddleware
from api.login_limits import login_guard
from api.showcase_limits import showcase_login_guard
from api.users import (
    UserCreate,
    UserManager,
    UserRead,
    UserUpdate,
    auth_backend,
    fastapi_users_instance,
    jwt_backend,
)
from fastapi_users.db import SQLAlchemyUserDatabase
from api.users import User

configure_logging()

# uvicorn's parent process imports the app before spawning workers, so raising here exits the
# whole server; raising in lifespan would leave the parent respawning dead workers forever.
ensure_single_worker()

async def _seed_demo_user() -> None:
    # Weak-password local test accounts: never create them on a deployed environment.
    if not settings.is_development:
        return
    async with async_session_maker() as session:
        user_db = SQLAlchemyUserDatabase(session, User)
        manager = UserManager(user_db)
        for user_data in [
            UserCreate(email="demo@demo.com", password="demo1234", nickname="justahacker", is_verified=True),
            UserCreate(email="alt@demo.com", password="demo1234", nickname="Demo Alt", is_verified=True),
        ]:
            try:
                await manager.create(user_data)
            except UserAlreadyExists:
                pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.validate_secret()
    async with engine.begin() as conn:
        await lock_schema_changes(conn)
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await conn.execute(text("CREATE EXTENSION IF NOT EXISTS pg_trgm"))
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_fdc_foods_description_trgm ON fdc_foods USING gin (description gin_trgm_ops)")
        )
        await initialize_vector_schema(conn)
        await conn.execute(text("ALTER TABLE recipe_embeddings ADD COLUMN IF NOT EXISTS dimensions INTEGER NOT NULL DEFAULT 768"))
        await conn.execute(text("ALTER TABLE recipe_embeddings ADD COLUMN IF NOT EXISTS document_version VARCHAR(30) NOT NULL DEFAULT 'v1'"))
        await conn.execute(text("ALTER TABLE meal_plan_entries ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now()"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_meal_plan_household_date ON meal_plan_entries (household_id, date)"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS position INTEGER"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS total_time_minutes INTEGER"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS issue_codes JSON NOT NULL DEFAULT '[]'"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS nutrition_provenance JSON NOT NULL DEFAULT '{}'"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS nutrition_status VARCHAR(20) NOT NULL DEFAULT 'unknown'"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS total_time_provenance JSON NOT NULL DEFAULT '{\"status\":\"unknown\"}'"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS allergen_status VARCHAR(20) NOT NULL DEFAULT 'unknown'"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS allergens_complete BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE recipe_allergen_checks ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0"))
        await conn.execute(text("ALTER TABLE recipe_allergen_checks ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS overview TEXT"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS source_title TEXT"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS title_evidence JSON NOT NULL DEFAULT '[]'"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS failure_stage VARCHAR(32)"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS outcome VARCHAR(20)"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS entry_point VARCHAR(20)"))
        await conn.execute(text("ALTER TABLE meal_plan_entries ADD COLUMN IF NOT EXISTS shopped_at TIMESTAMPTZ"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS residential_step VARCHAR(16)"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS residential_outcome VARCHAR(32)"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS progress_step VARCHAR(32)"))
        await conn.execute(text("ALTER TABLE households ADD COLUMN IF NOT EXISTS allergens JSONB"))
        await conn.execute(text("ALTER TABLE households ALTER COLUMN allergens TYPE JSONB USING allergens::jsonb"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS auto_substitute BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS personal_allergens JSONB"))
        await conn.execute(text("ALTER TABLE user_preferences ALTER COLUMN personal_allergens TYPE JSONB USING personal_allergens::jsonb"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS notes TEXT"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS source_notes TEXT"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS language VARCHAR(10)"))
        await conn.execute(text("ALTER TABLE user_preferences ALTER COLUMN language DROP NOT NULL"))
        await conn.execute(text("ALTER TABLE user_preferences ALTER COLUMN language DROP DEFAULT"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS unit_system VARCHAR(20) NOT NULL DEFAULT 'metric'"))
        await conn.execute(text("ALTER TABLE household_invitations ADD COLUMN IF NOT EXISTS invited_email VARCHAR(320)"))
        await conn.execute(text("ALTER TABLE household_invitations ALTER COLUMN invited_user_id DROP NOT NULL"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_account BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_sub VARCHAR(255)"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_refresh_token TEXT"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS has_password BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0"))
        await conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_disconnected BOOLEAN NOT NULL DEFAULT false"))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_apple_sub ON users (apple_sub)"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS share_imports_to_personal BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS recipe_serving_overrides JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS dish_type_tile_overrides JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS analytics_consent BOOLEAN"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS ai_consent BOOLEAN"))
        await conn.execute(text("ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS notify_household_activity BOOLEAN NOT NULL DEFAULT TRUE"))
        await conn.execute(text(
            "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS shopping_categories "
            "JSONB NOT NULL DEFAULT '[\"produce\", \"pantry\", \"dairy_eggs\", \"meat_seafood\", \"frozen\", \"other\"]'::jsonb"
        ))
        await conn.execute(text(
            "ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS show_completed_shopping_items "
            "BOOLEAN NOT NULL DEFAULT FALSE"
        ))
        await conn.execute(text(
            "ALTER TABLE shopping_list_items ADD COLUMN IF NOT EXISTS category "
            "VARCHAR(32) NOT NULL DEFAULT 'other'"
        ))
        await conn.execute(text("ALTER TABLE shopping_list_items ADD COLUMN IF NOT EXISTS restore_before_id UUID"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS household_id UUID REFERENCES households(id) ON DELETE CASCADE"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS idempotency_key UUID"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS shared_to_personal BOOLEAN NOT NULL DEFAULT FALSE"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS failure_code VARCHAR(64)"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS duplicate_recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS diagnostic_error VARCHAR"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS started_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS dismissed_at TIMESTAMP"))
        await conn.execute(text("ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS parent_recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL"))
        await conn.execute(text("ALTER TABLE import_jobs ALTER COLUMN attempts SET DEFAULT 0"))
        await conn.execute(text("ALTER TABLE import_jobs ALTER COLUMN model DROP NOT NULL"))
        await conn.execute(text("ALTER TABLE import_jobs ALTER COLUMN model DROP DEFAULT"))
        await conn.execute(text("ALTER TABLE meal_plan_entries ALTER COLUMN recipe_id DROP NOT NULL"))
        await conn.execute(text("ALTER TABLE meal_plan_entries ADD COLUMN IF NOT EXISTS text VARCHAR(200)"))
        await conn.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS edit_version INTEGER NOT NULL DEFAULT 1"))
        await add_taxonomy_columns(conn)
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS recipe_related_recipes ("
            "recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE, "
            "related_recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE, "
            "PRIMARY KEY (recipe_id, related_recipe_id), "
            "CONSTRAINT ck_recipe_related_recipes_order CHECK (recipe_id < related_recipe_id)"
            ")"
        ))
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS data_migrations ("
            "name TEXT PRIMARY KEY, completed_at TIMESTAMP NOT NULL)"
        ))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_import_jobs_user_idempotency_key ON import_jobs (user_id, idempotency_key)"))
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS recipe_public_shares ("
            "id UUID PRIMARY KEY, recipe_id UUID NOT NULL UNIQUE REFERENCES recipes(id) ON DELETE CASCADE, "
            "token VARCHAR(128) NOT NULL UNIQUE, created_at TIMESTAMP NOT NULL DEFAULT NOW(), expires_at TIMESTAMP NOT NULL)"
        ))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_recipe_public_shares_token ON recipe_public_shares (token)"))
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS recipe_public_share_library_additions ("
            "id UUID PRIMARY KEY, public_share_id UUID NOT NULL REFERENCES recipe_public_shares(id) ON DELETE CASCADE, "
            "user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE, "
            "created_at TIMESTAMP NOT NULL DEFAULT NOW(), CONSTRAINT uq_public_share_library_addition UNIQUE (public_share_id, user_id))"
        ))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_import_jobs_household_status ON import_jobs (household_id, status)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_import_jobs_user_status ON import_jobs (user_id, status)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_import_jobs_next_attempt_at ON import_jobs (next_attempt_at)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_import_jobs_result_recipe_id ON import_jobs (result_recipe_id)"))
        # Allergen preferences are predefined-only now — flatten the old
        # {predefined, custom} shape into a plain array of keys.
        await conn.execute(text(
            "UPDATE households SET allergens = "
            "COALESCE(allergens->'predefined', '[]'::jsonb) || COALESCE(allergens->'custom', '[]'::jsonb) "
            "WHERE allergens IS NOT NULL AND jsonb_typeof(allergens) = 'object'"
        ))
        await conn.execute(text(
            "UPDATE user_preferences SET personal_allergens = "
            "COALESCE(personal_allergens->'predefined', '[]'::jsonb) || COALESCE(personal_allergens->'custom', '[]'::jsonb) "
            "WHERE personal_allergens IS NOT NULL AND jsonb_typeof(personal_allergens) = 'object'"
        ))

        # households-v2: remove the NULL-household "personal" sentinel; recipes move to an
        # author + m2m household model. See docs/specs/household-v2.md.
        await conn.execute(text(
            "CREATE TABLE IF NOT EXISTS recipe_households ("
            "recipe_id UUID NOT NULL REFERENCES recipes(id) ON DELETE CASCADE, "
            "household_id UUID NOT NULL REFERENCES households(id) ON DELETE CASCADE, "
            "added_at TIMESTAMP NOT NULL DEFAULT NOW(), "
            "PRIMARY KEY (recipe_id, household_id))"
        ))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_recipe_households_household_id ON recipe_households (household_id)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS ix_recipe_related_recipes_related_recipe_id ON recipe_related_recipes (related_recipe_id)"))
        await conn.execute(text(
            "DO $$ BEGIN "
            "IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recipes' AND column_name = 'household_id') "
            "THEN INSERT INTO recipe_households (recipe_id, household_id, added_at) "
            "SELECT id, household_id, created_at FROM recipes WHERE household_id IS NOT NULL "
            "ON CONFLICT DO NOTHING; END IF; "
            "END $$;"
        ))

        await conn.execute(text(
            "DO $$ BEGIN "
            "IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'recipes' AND column_name = 'user_id') "
            "THEN ALTER TABLE recipes RENAME COLUMN user_id TO author_id; END IF; "
            "END $$;"
        ))
        await conn.execute(text("ALTER TABLE recipes ALTER COLUMN author_id DROP NOT NULL"))
        await conn.execute(text(
            "DO $$ DECLARE fk_name TEXT; BEGIN "
            "SELECT tc.constraint_name INTO fk_name FROM information_schema.table_constraints tc "
            "JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name "
            "WHERE tc.table_name = 'recipes' AND tc.constraint_type = 'FOREIGN KEY' AND kcu.column_name = 'author_id' LIMIT 1; "
            "IF fk_name IS NOT NULL THEN EXECUTE 'ALTER TABLE recipes DROP CONSTRAINT ' || quote_ident(fk_name); END IF; "
            "END $$;"
        ))
        await conn.execute(text(
            "ALTER TABLE recipes ADD CONSTRAINT recipes_author_id_fkey "
            "FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL"
        ))

        await conn.execute(text("ALTER TABLE households ADD COLUMN IF NOT EXISTS invite_code VARCHAR(8)"))
        await conn.execute(text(
            "DO $$ DECLARE h RECORD; candidate TEXT; BEGIN "
            "FOR h IN SELECT id FROM households WHERE invite_code IS NULL LOOP "
            "LOOP "
            "candidate := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)); "
            "EXIT WHEN NOT EXISTS (SELECT 1 FROM households WHERE invite_code = candidate); "
            "END LOOP; "
            "UPDATE households SET invite_code = candidate WHERE id = h.id; "
            "END LOOP; "
            "END $$;"
        ))
        await conn.execute(text("ALTER TABLE households ALTER COLUMN invite_code SET NOT NULL"))
        await conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_households_invite_code ON households (invite_code)"))

        await conn.execute(text("ALTER TABLE household_members ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'member'"))
        await conn.execute(text(
            "UPDATE household_members hm SET role = 'admin' "
            "WHERE hm.joined_at = (SELECT MIN(joined_at) FROM household_members WHERE household_id = hm.household_id) "
            "AND NOT EXISTS (SELECT 1 FROM household_members WHERE household_id = hm.household_id AND role = 'admin')"
        ))

        await conn.execute(text("DELETE FROM meal_plan_entries WHERE household_id IS NULL"))
        await conn.execute(text("ALTER TABLE meal_plan_entries ALTER COLUMN household_id SET NOT NULL"))
        await conn.execute(text(
            "DO $$ BEGIN "
            "IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'meal_plan_entries'::regclass "
            "AND conname = 'uq_meal_plan_personal') THEN "
            "ALTER TABLE meal_plan_entries DROP CONSTRAINT uq_meal_plan_personal; "
            "END IF; "
            "END $$;"
        ))
        await conn.execute(text("DROP INDEX IF EXISTS uq_meal_plan_personal"))
        await conn.execute(text("ALTER TABLE meal_plan_entries DROP CONSTRAINT IF EXISTS uq_meal_plan_household"))
        await conn.execute(text("DROP INDEX IF EXISTS uq_meal_plan_household"))

        await conn.execute(text("DELETE FROM shopping_list_items WHERE household_id IS NULL"))
        await conn.execute(text("ALTER TABLE shopping_list_items ALTER COLUMN household_id SET NOT NULL"))

        await conn.execute(text("ALTER TABLE import_jobs ALTER COLUMN household_id DROP NOT NULL"))

        await conn.execute(text("ALTER TABLE recipes DROP COLUMN IF EXISTS household_id"))
        await conn.execute(text("ALTER TABLE recipes DROP COLUMN IF EXISTS shared_to_personal"))
        await conn.execute(text("ALTER TABLE import_jobs DROP COLUMN IF EXISTS shared_to_personal"))
        await conn.execute(text("ALTER TABLE user_preferences DROP COLUMN IF EXISTS share_imports_to_personal"))
        await conn.execute(text("DROP TABLE IF EXISTS recipe_personal_links"))
        await conn.execute(text("DROP TABLE IF EXISTS household_leave_notifications"))

        # One-time orphan sweep. R2 thumbnails for pre-existing orphans are not purged here —
        # that requires the app-layer helper (services/orphan_cleanup.py) and runs going forward
        # from the routes that can create orphans, not from this SQL migration.
        await conn.execute(text(
            "DELETE FROM recipes WHERE author_id IS NULL "
            "AND NOT EXISTS (SELECT 1 FROM recipe_households WHERE recipe_id = recipes.id)"
        ))
    async with engine.begin() as conn:
        await lock_schema_changes(conn)
        await run_taxonomy_migration(conn)
    await _seed_demo_user()
    await showcase.ensure_showcase_user()
    showcase_task = asyncio.create_task(showcase.run())
    backfill_task = asyncio.create_task(run_automatic_backfill())
    shopping_events_task = asyncio.create_task(run_shopping_events_backfill())
    apple_pending_task = asyncio.create_task(run_apple_pending_cleanup())
    import_event_notifier.start()
    yield
    await import_event_notifier.stop()
    showcase_task.cancel()
    backfill_task.cancel()
    shopping_events_task.cancel()
    apple_pending_task.cancel()
    for task in (showcase_task, backfill_task, shopping_events_task, apple_pending_task):
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Carrot API",
    lifespan=lifespan,
    # No schema URL also turns off /docs and /redoc, so deployed environments do not list every route.
    openapi_url="/openapi.json" if settings.is_development else None,
)
init_sentry()

# Added first = innermost, so a 413 still gets CORS headers.
app.add_middleware(BodySizeLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Starlette's GZipMiddleware never compresses text/event-stream, so SSE stays unbuffered.
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=6)
app.add_middleware(AuthCookieRenewalMiddleware)

app.include_router(auth_verify_router, prefix="/api/auth", tags=["auth"])
app.include_router(signup_router, prefix="/api/auth", tags=["auth"])
app.include_router(google_auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(google_nonce_router, prefix="/api/auth", tags=["auth"])
app.include_router(apple_auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(events_router, prefix="/api")
app.include_router(export_router, prefix="/api")
app.include_router(households_router, prefix="/api")
app.include_router(images_router, prefix="/api")
app.include_router(imports_router, prefix="/api")
app.include_router(devices_router, prefix="/api")
app.include_router(live_activity_router, prefix="/api")
app.include_router(meal_plan_router, prefix="/api")
app.include_router(preferences_router, prefix="/api")
app.include_router(proxy_router, prefix="/api")
app.include_router(recipes_router, prefix="/api")
app.include_router(public_recipes_router, prefix="/api")
app.include_router(shopping_list_buy_again_router, prefix="/api")
app.include_router(shopping_list_router, prefix="/api")
app.include_router(tags_router, prefix="/api")

app.include_router(
    fastapi_users_instance.get_auth_router(auth_backend, requires_verification=True),
    prefix="/api/auth/cookie",
    tags=["auth"],
    dependencies=[Depends(login_guard), Depends(showcase_login_guard)],
)
app.include_router(
    fastapi_users_instance.get_auth_router(jwt_backend, requires_verification=True),
    prefix="/api/auth/jwt",
    tags=["auth"],
    dependencies=[Depends(login_guard), Depends(showcase_login_guard)],
)
app.include_router(users_router, prefix="/api/users", tags=["users"])
app.include_router(
    fastapi_users_instance.get_users_router(UserRead, UserUpdate),
    prefix="/api/users",
    tags=["users"],
)


@app.get("/healthz")
@app.get("/api/healthz")
async def health() -> dict[str, str]:
    return {"status": "ok"}
