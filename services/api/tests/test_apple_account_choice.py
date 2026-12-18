import asyncio
import inspect
import time
from datetime import datetime, timedelta
from unittest.mock import AsyncMock

import pytest
from apple_fakes import RAW_NONCE, apple_token, make_user, make_world
from cryptography.hazmat.primitives.asymmetric import rsa
from sentry_sdk.scrubber import EventScrubber

from api.services import apple_pending_logins
from api.services.apple_pending_logins import decrypt_refresh_token, hash_token
from api.services.monitoring import SENTRY_DENYLIST

SUB = "001234.abcdef.5678"
EMAIL = "person@example.com"


@pytest.fixture(scope="module")
def key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def world(monkeypatch, key):
    return make_world(monkeypatch, key)


def _login(world, *, sub=SUB, confirm=True, nonce=RAW_NONCE, code=None, name=None, **claims):
    body = {"identity_token": apple_token(world.key, sub=sub, **claims), "nonce": nonce}
    if confirm:
        body["confirm_new_account"] = True
    if code:
        body["authorization_code"] = code
    if name:
        body["full_name"] = name
    return world.client.post("/api/auth/apple", json=body)


def _verified(**extra):
    return dict(email=EMAIL, email_verified="true", **extra)


def _choice(world, **kwargs):
    response = _login(world, **{**_verified(), **kwargs})
    assert response.json()["status"] == "account_choice"
    return response.json()["pending_token"]


def _complete(world, token):
    return world.client.post("/api/auth/apple/complete-signup", json={"pending_token": token})


# ---- opting in ----------------------------------------------------------------------------------


def test_old_client_without_the_flag_still_creates_the_account_at_once(world):
    response = _login(world, confirm=False, name="Pat Person", **_verified())

    assert response.status_code == 200
    assert response.json()["is_new_user"] is True and response.json()["access_token"]
    assert [user.apple_sub for user in world.session.users] == [SUB]
    assert world.session.pending == []


def test_opt_in_creates_no_user_and_no_session_but_offers_the_choice(world):
    response = _login(world, name="Pat Person", code="abc", **_verified())

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert "set-cookie" not in response.headers
    body = response.json()
    assert set(body) == {"status", "pending_token", "email", "can_create"}
    assert (body["status"], body["email"], body["can_create"]) == ("account_choice", EMAIL, True)
    assert world.session.users == []
    assert len(world.session.pending) == 1


def test_only_the_token_hash_and_an_encrypted_refresh_token_are_stored(world):
    token = _choice(world, code="abc")
    [row] = world.session.pending

    assert row.token_hash == hash_token(token)
    assert token not in repr(vars(row))
    assert row.refresh_token_encrypted and "refresh-abc" not in row.refresh_token_encrypted
    assert world.exchanges == [("abc", "com.kulesza.carrot")]
    assert decrypt_refresh_token(row, token) == "refresh-abc"
    assert decrypt_refresh_token(row, token + "x") is None
    assert row.expires_at - row.created_at == apple_pending_logins.PENDING_LOGIN_LIFETIME


def test_without_a_code_no_refresh_token_is_stored(world):
    _choice(world)
    assert world.session.pending[0].refresh_token_encrypted is None
    assert world.exchanges == []


def test_opt_in_still_signs_in_a_known_apple_id_or_verified_email(world):
    world.session.users.append(make_user(apple_sub=SUB))
    assert _login(world, **_verified()).json()["is_new_user"] is False

    other = make_user("other@example.com")
    world.session.users.append(other)
    response = _login(world, sub="another-sub", email="Other@Example.com", email_verified=True)
    assert response.json()["is_new_user"] is False
    assert other.apple_sub == "another-sub"
    assert world.session.pending == []


def test_unverified_email_is_not_matched_and_cannot_create(world):
    existing = make_user()
    world.session.users.append(existing)

    response = _login(world, email=EMAIL, email_verified="false")

    assert response.json() == {
        "status": "account_choice",
        "pending_token": response.json()["pending_token"],
        "email": None,
        "can_create": False,
    }
    assert existing.apple_sub is None
    assert world.session.pending[0].email is None


@pytest.mark.parametrize("bad", [{"nonce": "wrong"}, {"aud": "com.other.app"}])
def test_opt_in_checks_nonce_and_audience_like_before(world, bad):
    response = _login(world, **{**_verified(), **bad})
    assert response.status_code == 400 and response.json()["detail"] == "APPLE_TOKEN_INVALID"
    assert world.session.pending == []


# ---- complete-signup ----------------------------------------------------------------------------


def test_complete_signup_creates_the_account_once(world):
    token = _choice(world, name="Pat Person", code="abc")

    response = _complete(world, token)

    assert response.status_code == 200
    assert response.json()["is_new_user"] is True and response.json()["access_token"]
    assert response.headers["set-cookie"].startswith(("pk_auth=", "__Host-pk_auth="))
    [user] = world.session.users
    assert (user.email, user.apple_sub, user.nickname, user.apple_refresh_token) == (
        EMAIL,
        SUB,
        "Pat Person",
        "refresh-abc",
    )
    assert world.session.pending == []

    again = _complete(world, token)
    assert again.status_code == 400 and again.json()["detail"] == "APPLE_PENDING_INVALID"


def test_after_a_lost_response_signing_in_with_apple_again_finds_the_account(world):
    token = _choice(world)
    _complete(world, token)

    retry = _complete(world, token)
    login = _login(world, **_verified())

    assert retry.status_code == 400
    assert login.json()["is_new_user"] is False and len(world.session.users) == 1


def test_unknown_expired_and_overlong_tokens_are_rejected(world):
    assert _complete(world, "nope").json()["detail"] == "APPLE_PENDING_INVALID"
    token = _choice(world)
    world.session.pending[0].expires_at = datetime.utcnow() - timedelta(seconds=1)
    assert _complete(world, token).json()["detail"] == "APPLE_PENDING_INVALID"
    assert world.session.users == []
    assert _complete(world, "x" * 129).status_code == 422


def test_a_newer_attempt_replaces_the_older_one_and_keeps_the_name(world):
    first = _choice(world, name="Pat Person", code="one")
    second = _choice(world, code="two")

    assert len(world.session.pending) == 1
    assert _complete(world, first).json()["detail"] == "APPLE_PENDING_INVALID"
    response = _complete(world, second)
    assert response.json()["is_new_user"] is True
    assert world.session.users[0].nickname == "Pat Person"
    assert world.session.users[0].apple_refresh_token == "refresh-two"


def test_a_token_only_creates_the_account_of_its_own_apple_id(world):
    mine = _choice(world, sub="sub-a", email="a@example.com")
    _choice(world, sub="sub-b", email="b@example.com")

    _complete(world, mine)

    assert [(u.email, u.apple_sub) for u in world.session.users] == [("a@example.com", "sub-a")]
    assert [row.apple_sub for row in world.session.pending] == ["sub-b"]


def test_complete_signup_never_links_to_an_account_that_has_the_email(world):
    token = _choice(world)
    existing = make_user()
    world.session.users.append(existing)

    response = _complete(world, token)

    assert response.status_code == 409 and response.json()["detail"] == "ACCOUNT_EXISTS"
    assert existing.apple_sub is None
    assert len(world.session.pending) == 1


def test_complete_signup_without_a_verified_email_is_refused(world):
    token = _choice(world, email=EMAIL, email_verified="false")
    response = _complete(world, token)
    assert response.status_code == 400 and response.json()["detail"] == "APPLE_EMAIL_MISSING"
    assert world.session.users == []


def test_complete_signup_signs_in_an_account_the_apple_id_gained_meanwhile(world):
    token = _choice(world)
    world.session.users.append(make_user("signed-up-elsewhere@example.com", apple_sub=SUB))

    response = _complete(world, token)

    assert response.json()["is_new_user"] is False
    assert len(world.session.users) == 1 and world.session.pending == []


def test_complete_signup_refuses_an_inactive_account(world):
    token = _choice(world)
    world.session.users.append(make_user("x@example.com", apple_sub=SUB, is_active=False))
    response = _complete(world, token)
    assert response.status_code == 400 and response.json()["detail"] == "LOGIN_BAD_CREDENTIALS"
    assert "access_token" not in response.text


def test_a_race_on_creation_ends_in_sign_in_or_account_exists(world):
    from sqlalchemy.exc import IntegrityError

    token = _choice(world)
    world.manager.create_error = IntegrityError("INSERT", {}, Exception("unique"))
    assert _complete(world, token).json()["detail"] == "ACCOUNT_EXISTS"
    assert len(world.session.pending) == 1 and world.session.rollbacks == 1

    # The other request created the account meanwhile: this one signs in to it.
    world.session.users.append(make_user(apple_sub=SUB))
    response = _complete(world, token)
    assert response.json()["is_new_user"] is False and world.session.pending == []


# ---- housekeeping -------------------------------------------------------------------------------


def test_new_attempts_delete_expired_rows(world):
    _choice(world, sub="old", email="old@example.com")
    world.session.pending[0].expires_at = datetime.utcnow() - timedelta(minutes=1)

    _choice(world)

    assert [row.apple_sub for row in world.session.pending] == [SUB]


@pytest.mark.asyncio
async def test_cleanup_loop_survives_errors(monkeypatch):
    cleanup = AsyncMock(side_effect=[RuntimeError("db down"), None, None])
    monkeypatch.setattr(apple_pending_logins, "cleanup_expired", cleanup)

    task = asyncio.create_task(apple_pending_logins.run_cleanup(interval_seconds=0))
    deadline = time.monotonic() + 5
    while cleanup.await_count < 3 and time.monotonic() < deadline:
        await asyncio.sleep(0.01)
    task.cancel()

    assert cleanup.await_count >= 3


def test_pending_token_is_scrubbed_from_sentry_events():
    assert "pending_token" in SENTRY_DENYLIST
    event = {"request": {"data": {"pending_token": "secret-value", "status": "x"}}}

    EventScrubber(denylist=[*SENTRY_DENYLIST], recursive=True).scrub_event(event)

    assert event["request"]["data"]["pending_token"].value == "[Filtered]"
    assert event["request"]["data"]["status"] == "x"


@pytest.mark.parametrize("module_name", ["api.main", "api.worker"])
def test_schema_lock_is_taken_first_in_every_startup_transaction(module_name):
    import importlib

    source = inspect.getsource(importlib.import_module(module_name))
    blocks = source.split("engine.begin() as ")[1:]
    assert blocks
    for block in blocks:
        first_statement = block.split("\n", 1)[1].strip()
        assert first_statement.startswith("await lock_schema_changes(")
