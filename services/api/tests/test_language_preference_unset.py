from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from api.models import UserPreferences, UserPreferencesOut, UserPreferencesUpdate
from api.routes.preferences import update


def _session(prefs=None) -> MagicMock:
    session = MagicMock()
    session.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=prefs)))
    session.commit = AsyncMock()
    session.refresh = AsyncMock()
    return session


@pytest.fixture(autouse=True)
def _passthrough_validate(monkeypatch) -> None:
    monkeypatch.setattr(update.UserPreferencesOut, "model_validate", staticmethod(lambda prefs: prefs))


def test_language_is_unset_by_default() -> None:
    assert UserPreferences(user_id=uuid4()).language is None
    assert UserPreferencesOut(week_start_day=1).language is None


@pytest.mark.asyncio
async def test_unrelated_update_leaves_language_unset() -> None:
    prefs = await update.update_preferences(
        body=UserPreferencesUpdate(week_start_day=0), user=SimpleNamespace(id=uuid4()), session=_session()
    )

    assert prefs.language is None


@pytest.mark.asyncio
async def test_seeding_language_on_unset_preferences() -> None:
    existing = SimpleNamespace(language=None, ai_consent=None, personal_allergens=None)

    await update.update_preferences(
        body=UserPreferencesUpdate(language="pt"), user=SimpleNamespace(id=uuid4()), session=_session(existing)
    )

    assert existing.language == "pt"
