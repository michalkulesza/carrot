from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from api.models import UserPreferencesUpdate
from api.routes import preferences


def _session(prefs=None) -> MagicMock:
    session = MagicMock()
    session.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=prefs)))
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


@pytest.fixture(autouse=True)
def _passthrough_validate(monkeypatch) -> None:
    monkeypatch.setattr(preferences.UserPreferencesOut, "model_validate", staticmethod(lambda prefs: prefs))


async def _put(body: UserPreferencesUpdate, session: MagicMock):
    return await preferences.update_preferences(body=body, user=SimpleNamespace(id=uuid4()), session=session)


@pytest.mark.asyncio
async def test_consent_defaults_to_null_on_new_preferences() -> None:
    prefs = await _put(UserPreferencesUpdate(language="en"), _session())

    assert prefs.analytics_consent is None


@pytest.mark.asyncio
@pytest.mark.parametrize("value", [True, False])
async def test_consent_is_stored_on_new_preferences(value) -> None:
    prefs = await _put(UserPreferencesUpdate(analytics_consent=value), _session())

    assert prefs.analytics_consent is value


@pytest.mark.asyncio
async def test_consent_can_be_withdrawn_and_unrelated_updates_keep_it() -> None:
    existing = SimpleNamespace(analytics_consent=True, language="en", week_start_day=1, auto_substitute=False,
                               personal_allergens=None, unit_system="metric", shopping_categories=[],
                               show_completed_shopping_items=False)

    await _put(UserPreferencesUpdate(language="pl"), _session(existing))
    assert existing.analytics_consent is True

    await _put(UserPreferencesUpdate(analytics_consent=False), _session(existing))
    assert existing.analytics_consent is False
