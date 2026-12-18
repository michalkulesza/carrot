from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from apple_fakes import RAW_NONCE, apple_token, make_user, make_world, session_token
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException

from api.routes.users import connect_pending_apple
from api.services import apple_accounts

SUB = "001234.abcdef.5678"
OTHER_SUB = "009999.zzzzzz.0000"
EMAIL = "person@example.com"
CONNECT = "/api/users/me/apple/connect"
PENDING = "/api/users/me/apple/connect-pending"
SHOWCASE = "showcase@demo.com"


@pytest.fixture(scope="module")
def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def world(monkeypatch, key):
    world = make_world(monkeypatch, key)
    world.user = make_user(has_password=True)
    world.session.users.append(world.user)
    world.current["user"] = world.user
    return world


def _connect(world, *, sub=SUB, code="abc", nonce=RAW_NONCE, **claims):
    body = {"identity_token": apple_token(world.key, sub=sub, **claims), "nonce": nonce}
    if code:
        body["authorization_code"] = code
    return world.client.post(CONNECT, json=body)


def _park(world, *, sub=SUB, **claims):
    """A pending Apple login for an Apple email that is not the account's."""
    response = _connect(world, sub=sub, email="relay@privaterelay.appleid.com", email_verified="true", **claims)
    assert response.json()["status"] == "reauth_required"
    return response.json()["pending_token"]


def _pending(world, token, *, bearer=None, **body):
    headers = {"Authorization": f"Bearer {bearer}"} if bearer else {}
    return world.client.post(PENDING, json={"pending_token": token, **body}, headers=headers)


# ---- connect ------------------------------------------------------------------------------------


def test_matching_apple_email_links_at_once_ignoring_case(world):
    response = _connect(world, email="Person@Example.com", email_verified=True)

    assert response.json() == {"status": "connected"}
    assert response.headers["cache-control"] == "no-store"
    assert (world.user.apple_sub, world.user.apple_refresh_token) == (SUB, "refresh-abc")
    assert world.session.pending == []


def test_linking_without_a_code_keeps_an_existing_refresh_token(world):
    world.user.apple_refresh_token = "old-refresh"

    _connect(world, code=None, email=EMAIL, email_verified=True)

    assert (world.user.apple_sub, world.user.apple_refresh_token) == (SUB, "old-refresh")


def test_a_different_apple_email_links_nothing_and_asks_for_proof(world):
    response = _connect(world, email="relay@privaterelay.appleid.com", email_verified="true")

    body = response.json()
    assert body["status"] == "reauth_required" and body["pending_token"]
    assert response.headers["cache-control"] == "no-store"
    assert world.user.apple_sub is None
    assert len(world.session.pending) == 1


def test_an_unverified_apple_email_does_not_count_as_matching(world):
    response = _connect(world, email=EMAIL, email_verified="false")
    assert response.json()["status"] == "reauth_required" and world.user.apple_sub is None


def test_connect_rejects_a_bad_nonce_and_audience(world):
    for bad in ({"nonce": "wrong"}, {"aud": "com.other.app"}):
        response = _connect(world, email=EMAIL, email_verified=True, **bad)
        assert response.status_code == 400 and response.json()["detail"] == "APPLE_TOKEN_INVALID"
    assert world.user.apple_sub is None and world.session.pending == []


def test_connect_conflicts_are_reported_before_the_code_is_exchanged(world):
    world.session.users.append(make_user("other@example.com", apple_sub=SUB))
    elsewhere = _connect(world, email=EMAIL, email_verified=True)
    assert (elsewhere.status_code, elsewhere.json()["detail"]) == (409, "APPLE_LINKED_ELSEWHERE")

    world.user.apple_sub = OTHER_SUB
    other_id = _connect(world, sub="third-sub", email=EMAIL, email_verified=True)
    assert (other_id.status_code, other_id.json()["detail"]) == (409, "APPLE_ALREADY_CONNECTED")
    assert world.exchanges == [] and world.session.pending == []


def test_connecting_the_same_apple_id_again_succeeds_without_exchanging(world):
    world.user.apple_sub = SUB

    response = _connect(world, email="relay@privaterelay.appleid.com", email_verified="true")

    assert response.json() == {"status": "connected"}
    assert world.exchanges == [] and world.session.pending == []


def test_the_showcase_account_cannot_connect(world):
    world.user.email = SHOWCASE
    assert _connect(world, email=SHOWCASE, email_verified=True).json()["detail"] == "SHOWCASE_ACCOUNT_PROTECTED"
    token = "unused"
    assert _pending(world, token, current_password="x").status_code == 403
    assert world.user.apple_sub is None


def test_nobody_signed_in_gets_401(world):
    world.current["user"] = None
    assert _connect(world, email=EMAIL, email_verified=True).status_code == 401
    assert _pending(world, "token").status_code == 401


# ---- connect-pending ----------------------------------------------------------------------------


def test_right_after_signing_in_no_more_proof_is_needed(world):
    token = _park(world)

    response = _pending(world, token, bearer=session_token(world.user))

    assert response.json() == {"status": "connected"}
    assert (world.user.apple_sub, world.user.apple_refresh_token) == (SUB, "refresh-abc")
    assert world.session.pending == []
    assert _pending(world, token, bearer=session_token(world.user)).json()["detail"] == "APPLE_PENDING_INVALID"


def test_an_older_session_needs_the_password_or_a_code(world):
    token = _park(world)
    old_session = session_token(world.user, auth_time=datetime.utcnow().timestamp() - 3600)

    bare = _pending(world, token, bearer=old_session)
    wrong = _pending(world, token, bearer=old_session, current_password="nope")
    right = _pending(world, token, bearer=old_session, current_password="secret-password")

    assert (bare.status_code, bare.json()["detail"]) == (403, "APPLE_REAUTH_REQUIRED")
    assert (wrong.status_code, wrong.json()["detail"]) == (400, "CURRENT_PASSWORD_INVALID")
    assert right.json() == {"status": "connected"} and world.user.apple_sub == SUB


def test_a_cookie_session_has_no_start_time_and_needs_proof(world):
    token = _park(world)

    assert _pending(world, token).json()["detail"] == "APPLE_REAUTH_REQUIRED"
    assert world.user.apple_sub is None and len(world.session.pending) == 1


def test_a_fresh_token_of_another_user_next_to_the_victims_session_proves_nothing(world):
    token = _park(world)
    attacker = make_user("attacker@example.com")

    response = _pending(world, token, bearer=session_token(attacker))

    assert response.status_code == 403 and world.user.apple_sub is None


@pytest.mark.parametrize("variant", [{"kind": "cookie"}, {"kind": None}, {"tv": 5}])
def test_only_a_current_bearer_token_of_the_same_user_counts(world, variant):
    token = _park(world)
    assert _pending(world, token, bearer=session_token(world.user, **variant)).status_code == 403
    assert world.user.apple_sub is None


def test_a_wrong_code_leaves_the_pending_login_usable(world, monkeypatch):
    world.user.has_password = False
    purposes = []

    async def reauthenticate(session, user, helper, *, purpose, current_password, code):
        purposes.append(purpose)
        if code != "123456":
            await session.commit()  # the failed attempt is counted
            raise HTTPException(status_code=400, detail="ACCOUNT_CODE_INVALID")

    monkeypatch.setattr(connect_pending_apple, "reauthenticate", reauthenticate)
    token = _park(world)

    wrong = _pending(world, token, code="000000")
    right = _pending(world, token, code="123456")

    assert wrong.json()["detail"] == "ACCOUNT_CODE_INVALID" and len(purposes) == 2
    assert purposes == ["apple_link", "apple_link"]
    assert right.json() == {"status": "connected"} and world.user.apple_sub == SUB


def test_a_pending_login_only_links_its_own_apple_id(world):
    mine = _park(world, sub="sub-mine")
    _park(world, sub="sub-theirs")

    _pending(world, mine, current_password="secret-password")

    assert world.user.apple_sub == "sub-mine"
    assert [row.apple_sub for row in world.session.pending] == ["sub-theirs"]


def test_expired_unknown_and_replaced_pending_tokens_are_invalid(world):
    first = _park(world)
    second = _park(world)
    assert _pending(world, first, current_password="secret-password").json()["detail"] == "APPLE_PENDING_INVALID"
    assert _pending(world, "unknown", current_password="secret-password").status_code == 400
    world.session.pending[0].expires_at = datetime.utcnow() - timedelta(seconds=1)
    assert _pending(world, second, current_password="secret-password").json()["detail"] == "APPLE_PENDING_INVALID"
    assert world.user.apple_sub is None


def test_failed_linking_keeps_the_pending_login(world):
    token = _park(world)
    world.session.users.append(make_user("other@example.com", apple_sub=SUB))

    response = _pending(world, token, bearer=session_token(world.user))

    assert (response.status_code, response.json()["detail"]) == (409, "APPLE_LINKED_ELSEWHERE")
    assert len(world.session.pending) == 1 and world.user.apple_sub is None


def test_an_account_with_another_apple_id_is_refused(world):
    token = _park(world)
    world.user.apple_sub = OTHER_SUB
    response = _pending(world, token, bearer=session_token(world.user))
    assert (response.status_code, response.json()["detail"]) == (409, "APPLE_ALREADY_CONNECTED")
    assert world.user.apple_sub == OTHER_SUB and len(world.session.pending) == 1


def test_linking_the_same_apple_id_again_succeeds_and_uses_up_the_token(world):
    token = _park(world)
    world.user.apple_sub = SUB

    response = _pending(world, token)

    assert response.json() == {"status": "connected"} and world.session.pending == []


def test_a_lost_race_to_another_account_is_a_409_and_touches_no_stale_state(world):
    token = _park(world)
    world.session.fail_next_user_update = True

    response = _pending(world, token, bearer=session_token(world.user))

    assert (response.status_code, response.json()["detail"]) == (409, "APPLE_LINKED_ELSEWHERE")
    assert world.session.rollbacks == 1 and len(world.session.pending) == 1


def test_clients_never_see_a_401_from_the_linking_failures(world):
    token = _park(world)
    statuses = {
        _pending(world, token).status_code,
        _pending(world, token, current_password="nope").status_code,
        _pending(world, "unknown").status_code,
    }
    assert 401 not in statuses


def test_the_apple_id_is_never_exposed_on_the_profile():
    from api.users import UserRead

    assert "apple_sub" not in UserRead.model_fields and "apple_refresh_token" not in UserRead.model_fields
    user = SimpleNamespace(apple_sub=None)
    from api.users import User

    assert User.apple_account.fget(user) is False
    assert User.apple_account.fget(SimpleNamespace(apple_sub="x")) is True


# ---- link_apple on its own ----------------------------------------------------------------------


@pytest.mark.asyncio
async def test_link_apple_needs_no_commit_of_its_own(world):
    await apple_accounts.link_apple(world.session, world.user, SUB, None)
    assert world.user.apple_sub == SUB and world.session.commits == 0


@pytest.mark.asyncio
async def test_deleting_the_account_revokes_the_linked_refresh_token(monkeypatch):
    from fastapi_users import BaseUserManager

    from api import users

    revoke = AsyncMock()
    monkeypatch.setattr(users, "revoke_apple_refresh_token", revoke)
    monkeypatch.setattr(BaseUserManager, "delete", AsyncMock())
    user = make_user(apple_sub=SUB, apple_refresh_token="refresh-abc")

    await users.UserManager(SimpleNamespace()).delete(user)  # type: ignore[arg-type]

    revoke.assert_awaited_once_with("refresh-abc")
