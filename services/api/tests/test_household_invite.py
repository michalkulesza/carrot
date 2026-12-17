import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import BackgroundTasks, HTTPException
from pydantic import ValidationError

from api.models import HouseholdInvitation
from api.rate_limit import limiter
from api.routes.households import invite


@pytest.fixture(autouse=True)
def _setup(monkeypatch):
    limiter.reset()
    monkeypatch.setattr(invite, "_require_member", AsyncMock())
    monkeypatch.setattr(invite, "_first_preferred_language", AsyncMock(return_value="en"))
    yield
    limiter.reset()


def _session(household, target=None, member=None, pending=None):
    session = AsyncMock()
    session.add = MagicMock()
    # household, target user, [already member, pending] (known user) | [pending email] (unknown)
    values = [household, target] + ([member, pending] if target is not None else [pending])
    session.scalar.side_effect = values
    return session


async def _call(session, email="x@example.com", user=None):
    user = user or SimpleNamespace(id=uuid.uuid4(), nickname="Me", email="me@example.com")
    return await invite.invite_user(uuid.uuid4(), invite.InviteRequest(email=email), BackgroundTasks(), user, session)


def test_email_is_validated() -> None:
    with pytest.raises(ValidationError):
        invite.InviteRequest(email="not-an-email")


@pytest.mark.asyncio
async def test_same_response_for_new_member_and_pending(monkeypatch) -> None:
    send = AsyncMock()
    monkeypatch.setattr("api.services.email.send_household_invitation", send)
    household = SimpleNamespace(name="Home")
    target = SimpleNamespace(id=uuid.uuid4())

    fresh = await _call(_session(household, None, pending=None))
    assert send.await_count == 1
    unknown_pending = await _call(_session(household, None, pending=object()))
    is_member = await _call(_session(household, target, member=object(), pending=None))
    has_pending = await _call(_session(household, target, member=None, pending=object()))
    assert fresh == unknown_pending == is_member == has_pending == {"detail": "Invitation sent"}
    assert send.await_count == 1  # duplicates and members get no new email


@pytest.mark.asyncio
async def test_no_duplicate_invitation_rows() -> None:
    session = _session(SimpleNamespace(name="Home"), None, pending=object())
    await _call(session)
    assert not any(isinstance(c.args[0], HouseholdInvitation) for c in session.add.call_args_list)


@pytest.mark.asyncio
async def test_invites_are_rate_limited_per_user(monkeypatch) -> None:
    monkeypatch.setattr("api.services.email.send_household_invitation", AsyncMock())
    user = SimpleNamespace(id=uuid.uuid4(), nickname=None, email="me@example.com")
    with pytest.raises(HTTPException) as exc:
        for _ in range(11):
            await _call(_session(SimpleNamespace(name="Home"), None, pending=object()), user=user)
    assert exc.value.status_code == 429
