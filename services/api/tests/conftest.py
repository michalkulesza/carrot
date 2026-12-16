import pytest

import api.config

# Replaced before any test imports api modules, so a developer's local .env files never leak into tests.
api.config.settings = api.config.Settings(_env_file=None)  # type: ignore[call-arg]


@pytest.fixture
def production_sentry(monkeypatch):
    monkeypatch.setattr(api.config.settings, "sentry_dsn", "https://k@example.ingest.sentry.io/1")
    monkeypatch.setattr(api.config.settings, "sentry_environment", "production")


@pytest.fixture(autouse=True)
def no_job_user_email_lookup(monkeypatch):
    from unittest.mock import AsyncMock

    from api.services import import_worker

    monkeypatch.setattr(import_worker, "_job_user_email", AsyncMock(return_value=None))


@pytest.fixture(autouse=True)
def reset_rate_limits():
    """The shared in-process limiter would otherwise carry counters between tests."""
    from api import rate_limit

    rate_limit.limiter.reset()
    yield
    rate_limit.limiter.reset()


@pytest.fixture(autouse=True)
def no_cup_resolution_or_background_lookup(monkeypatch):
    """Saves and previews would otherwise query the conversions table and queue real AI lookups."""
    from unittest.mock import AsyncMock

    from api.services import variant_rebuild

    monkeypatch.setattr(variant_rebuild, "resolve_cup_conversions", AsyncMock(return_value={}))
    monkeypatch.setattr(variant_rebuild, "schedule_cup_lookup", lambda *_args, **_kwargs: None)


@pytest.fixture(autouse=True)
def reset_cup_resolver_state():
    """The lookup cache, in-flight resolutions and AI slots are process-wide; start each test clean."""
    from api.services import cup_resolver, variant_rebuild

    cup_resolver.reset_cup_state()
    variant_rebuild._pending_lookups.clear()
    yield
    cup_resolver.reset_cup_state()
    variant_rebuild._pending_lookups.clear()


@pytest.fixture(autouse=True)
def unanswered_ai_consent(monkeypatch):
    """Tests have no database: every user is un-asked (`null`) unless a test sets consent itself."""
    from unittest.mock import AsyncMock

    from api.services import ai_consent

    monkeypatch.setattr(ai_consent, "user_consent", AsyncMock(return_value=None))
    monkeypatch.setattr(ai_consent, "declined_recipe_ids", AsyncMock(return_value=set()))

    from api.routes.preferences import update as preferences_update

    monkeypatch.setattr(preferences_update, "publish_checking_recipes_changed", AsyncMock())
