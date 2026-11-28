import uuid
from unittest.mock import MagicMock

import pytest

from api.services import analytics


@pytest.fixture
def client(monkeypatch) -> MagicMock:
    mock = MagicMock()
    monkeypatch.setattr(analytics, "_client", lambda: mock)
    return mock


def _kwargs(job_id: uuid.UUID, user_id: uuid.UUID) -> dict:
    return dict(
        job_id=job_id,
        user_id=user_id,
        source_type="website",
        entry_point="app",
        duration_seconds=12.34,
        used_residential_proxy=False,
        has_nutrition=True,
    )


@pytest.mark.asyncio
async def test_sends_with_consent_and_insert_id(client, monkeypatch) -> None:
    async def consented(_user_id):
        return True

    monkeypatch.setattr(analytics, "_has_consent", consented)
    job_id, user_id = uuid.uuid4(), uuid.uuid4()

    await analytics.track_recipe_imported(**_kwargs(job_id, user_id))

    client.track.assert_called_once()
    distinct_id, event, props = client.track.call_args.args
    assert distinct_id == str(user_id)
    assert event == "recipe_imported"
    assert props["$insert_id"] == str(job_id)
    assert props["entry_point"] == "app"
    assert props["duration_seconds"] == 12.3
    assert props["has_nutrition"] is True


@pytest.mark.asyncio
@pytest.mark.parametrize("consent", [False, None])
async def test_not_sent_without_consent(client, monkeypatch, consent) -> None:
    async def lookup(_user_id):
        return consent is True

    monkeypatch.setattr(analytics, "_has_consent", lookup)

    await analytics.track_recipe_imported(**_kwargs(uuid.uuid4(), uuid.uuid4()))

    client.track.assert_not_called()


@pytest.mark.asyncio
async def test_noop_without_token(monkeypatch) -> None:
    monkeypatch.setattr(analytics, "_client", lambda: None)

    await analytics.track_recipe_imported(**_kwargs(uuid.uuid4(), uuid.uuid4()))


@pytest.mark.asyncio
async def test_omits_missing_entry_point(client, monkeypatch) -> None:
    async def consented(_user_id):
        return True

    monkeypatch.setattr(analytics, "_has_consent", consented)

    await analytics.track_recipe_imported(**{**_kwargs(uuid.uuid4(), uuid.uuid4()), "entry_point": None})

    assert "entry_point" not in client.track.call_args.args[2]


@pytest.mark.asyncio
async def test_failures_are_swallowed(client, monkeypatch) -> None:
    async def consented(_user_id):
        return True

    monkeypatch.setattr(analytics, "_has_consent", consented)
    client.track.side_effect = RuntimeError("mixpanel down")

    await analytics.track_recipe_imported(**_kwargs(uuid.uuid4(), uuid.uuid4()))


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("https://www.instagram.com/reel/abc", "instagram"),
        ("https://vm.tiktok.com/xyz", "tiktok"),
        ("https://example.com/recipe", "website"),
        (None, "other"),
    ],
)
def test_classify_source_type(url, expected) -> None:
    assert analytics.classify_source_type(url) == expected
