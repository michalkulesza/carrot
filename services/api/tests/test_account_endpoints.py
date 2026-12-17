"""Account endpoints under /api/users/me: change email, set/change password, disconnect Google,
delete account. Endpoint functions are called directly against an in-memory session."""

import hashlib
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException, Response
from fastapi_users.password import PasswordHelper
from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from api.models import AccountActionCode, HouseholdMember, Recipe, UserPreferences
from api.routes.households import common as households_common
from api.routes.users import (
    change_password,
    common,
    confirm_email_change,
    connect_google,
    delete_me,
    disconnect_google,
    request_action_code,
    request_email_change,
    update_me,
)
from api.services.code_attempts import MAX_CODE_ATTEMPTS
from api.users import SHOWCASE_EMAIL, UserManager, UserUpdate

PASSWORD = "correct horse"
HELPER = PasswordHelper()
EMAIL = "me@example.com"
NEW_EMAIL = "new@example.com"


class FakeResult:
    def __init__(self, value=None, rows=None):
        self.value = value
        self.rows = rows or []

    def scalar_one_or_none(self):
        return self.value

    def scalars(self):
        return self

    def all(self):
        return self.rows


class FakeSession:
    """Just enough of AsyncSession for the account endpoints: a table of AccountActionCode rows plus
    canned answers for the other lookups."""

    def __init__(self):
        self.codes: list[AccountActionCode] = []
        self.taken_emails: set[str] = set()
        self.authored_recipe_ids: list[uuid.UUID] = []
        self.household_ids: list[uuid.UUID] = []
        self.user_lookup = None
        self.commits = 0
        self.rollbacks = 0
        self.language = None

    async def execute(self, stmt):
        params = stmt.compile().params
        if stmt.is_select:
            entity = stmt.column_descriptions[0]
            if entity["entity"] is AccountActionCode:
                return FakeResult(self._match(params))
            if entity["entity"] is Recipe:
                return FakeResult(rows=[(rid,) for rid in self.authored_recipe_ids])
            if entity["entity"] is HouseholdMember:
                return FakeResult(rows=self.household_ids)
            return FakeResult()
        if stmt.table.name == "account_action_codes":
            return self._write_codes(stmt, params)
        return FakeResult()

    def _match(self, params):
        user_id = next(v for k, v in params.items() if k.startswith("user_id"))
        purpose = next(v for k, v in params.items() if k.startswith("purpose"))
        target = next((v for k, v in params.items() if k.startswith("target_email")), None)
        for row in self.codes:
            if row.user_id == user_id and row.purpose == purpose and (target is None or row.target_email == target):
                return row
        return None

    def _write_codes(self, stmt, params):
        if stmt.is_delete and "user_id_1" in params:
            purpose = params["purpose_1"]
            self.codes = [c for c in self.codes if not (c.user_id == params["user_id_1"] and c.purpose == purpose)]
            return FakeResult()
        row = next((c for c in self.codes if c.id == params["id_1"]), None)
        if row is None or row.attempts >= MAX_CODE_ATTEMPTS:
            return FakeResult(None)
        if stmt.is_delete:
            self.codes.remove(row)
            return FakeResult(row.id)
        row.attempts += 1
        return FakeResult(row.attempts)

    async def scalar(self, stmt):
        params = stmt.compile().params
        if any(v in self.taken_emails for v in params.values() if isinstance(v, str)):
            return uuid.uuid4()
        if stmt.column_descriptions[0]["entity"] is UserPreferences:
            return self.language
        return None

    async def get(self, model, key):
        return self.user_lookup

    def add(self, row):
        if isinstance(row, AccountActionCode):
            row.id = row.id or uuid.uuid4()
            row.attempts = row.attempts or 0
            row.created_at = row.created_at or datetime.utcnow()
            self.codes.append(row)

    async def commit(self):
        self.commits += 1

    async def rollback(self):
        self.rollbacks += 1

    def code_for(self, purpose):
        return next((c for c in self.codes if c.purpose == purpose), None)


@pytest.fixture
def session():
    return FakeSession()


@pytest.fixture
def sent(monkeypatch):
    """Emails the endpoints tried to send."""
    mails: list[tuple] = []

    async def send_code(to, code, purpose, language=None):
        mails.append(("code", to, purpose, code))

    async def send_notice(to, new_email, language=None):
        mails.append(("notice", to, new_email))

    for module in (request_email_change, request_action_code):
        monkeypatch.setattr(module, "send_account_action_code", send_code)
    monkeypatch.setattr(confirm_email_change, "send_email_changed_notice", send_notice)
    return mails


@pytest.fixture
def manager():
    return UserManager(None)


def make_user(*, has_password=True, email=EMAIL, google_account=False, apple_sub=None):
    return SimpleNamespace(
        id=uuid.uuid4(),
        email=email,
        hashed_password=HELPER.hash(PASSWORD) if has_password else HELPER.hash("random-placeholder"),
        has_password=has_password,
        password_changed_at=None,
        token_version=0,
        google_account=google_account,
        apple_sub=apple_sub,
        is_verified=False,
        active_household_id=None,
    )


def seed_code(session, user, purpose, code="123456", *, target_email=None, attempts=0, expires_in=600):
    row = AccountActionCode(
        user_id=user.id,
        purpose=purpose,
        target_email=target_email,
        code_hash=hashlib.sha256(code.encode()).hexdigest(),
        expires_at=datetime.utcnow() + timedelta(seconds=expires_in),
        attempts=attempts,
    )
    session.add(row)
    return row


async def expect_http(awaitable, status_code, detail):
    with pytest.raises(HTTPException) as caught:
        await awaitable
    assert caught.value.status_code == status_code
    assert caught.value.detail == detail


def fake_request(host="9.9.9.9", authorization=None):
    headers = {"authorization": authorization} if authorization else {}
    return SimpleNamespace(client=SimpleNamespace(host=host), headers=headers)


# ---- shared helpers ----------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_issued_code_is_stored_hashed_and_resend_is_throttled(session):
    user = make_user()
    code = await common.issue_code(session, user.id, common.PURPOSE_PASSWORD_SET)

    row = session.code_for(common.PURPOSE_PASSWORD_SET)
    assert len(code) == 6 and code.isdigit()
    assert row.code_hash == hashlib.sha256(code.encode()).hexdigest()
    assert await common.issue_code(session, user.id, common.PURPOSE_PASSWORD_SET) is None


@pytest.mark.asyncio
async def test_wrong_code_counts_attempts_and_locks_after_the_cap(session):
    user = make_user()
    row = seed_code(session, user, common.PURPOSE_PASSWORD_SET)

    for _ in range(MAX_CODE_ATTEMPTS - 1):
        await expect_http(common.check_code(session, row, "000000"), 400, "ACCOUNT_CODE_INVALID")
    await expect_http(common.check_code(session, row, "000000"), 400, "ACCOUNT_CODE_TOO_MANY_ATTEMPTS")
    await expect_http(common.check_code(session, row, "123456"), 400, "ACCOUNT_CODE_TOO_MANY_ATTEMPTS")


@pytest.mark.asyncio
async def test_expired_and_missing_codes_are_rejected(session):
    user = make_user()
    expired = seed_code(session, user, common.PURPOSE_PASSWORD_SET, expires_in=-1)

    await expect_http(common.check_code(session, expired, "123456"), 400, "ACCOUNT_CODE_EXPIRED")
    await expect_http(common.check_code(session, None, "123456"), 400, "ACCOUNT_CODE_INVALID")
    await expect_http(common.check_code(session, expired, None), 400, "ACCOUNT_CODE_INVALID")


@pytest.mark.asyncio
async def test_a_code_can_only_be_used_once(session):
    user = make_user()
    row = seed_code(session, user, common.PURPOSE_PASSWORD_SET)

    await common.use_up_code(session, row)
    await expect_http(common.use_up_code(session, row), 400, "ACCOUNT_CODE_INVALID")


def test_wrong_password_guesses_are_limited_per_user(manager):
    user = make_user()

    for _ in range(10):
        with pytest.raises(HTTPException) as caught:
            common.verify_current_password(user, "nope", manager.password_helper)
        assert caught.value.detail == "CURRENT_PASSWORD_INVALID"
    with pytest.raises(HTTPException) as caught:
        common.verify_current_password(user, PASSWORD, manager.password_helper)
    assert caught.value.status_code == 429
    # Another user is unaffected.
    common.verify_current_password(make_user(), PASSWORD, manager.password_helper)


def test_missing_password_is_a_400_not_a_401(manager):
    with pytest.raises(HTTPException) as caught:
        common.verify_current_password(make_user(), None, manager.password_helper)
    assert (caught.value.status_code, caught.value.detail) == (400, "CURRENT_PASSWORD_REQUIRED")


@pytest.mark.asyncio
async def test_code_requests_are_rate_limited_per_user_and_ip():
    user = make_user()
    for _ in range(6):
        await common.limit_account_code_request(fake_request("1.1.1.1"), user)
    with pytest.raises(HTTPException) as caught:
        await common.limit_account_code_request(fake_request("2.2.2.2"), user)
    assert caught.value.status_code == 429


@pytest.mark.asyncio
async def test_code_verification_is_rate_limited_per_user():
    user = make_user()
    for _ in range(20):
        await common.limit_account_code_verify(fake_request(), user)
    with pytest.raises(HTTPException) as caught:
        await common.limit_account_code_verify(fake_request("3.3.3.3"), user)
    assert caught.value.status_code == 429


# ---- PATCH /me ---------------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_patch_me_rejects_email_and_password_changes():
    user = make_user()
    updater = SimpleNamespace(update=AsyncMock())

    await expect_http(
        update_me.update_me(UserUpdate(email="x@example.com"), user, updater), 400, "USE_ACCOUNT_ENDPOINTS"
    )
    await expect_http(
        update_me.update_me(UserUpdate(password="hunter2hunter2"), user, updater), 400, "USE_ACCOUNT_ENDPOINTS"
    )
    updater.update.assert_not_awaited()


@pytest.mark.asyncio
async def test_patch_me_still_updates_the_nickname_only():
    user = make_user()
    updater = SimpleNamespace(update=AsyncMock(return_value=user))

    await update_me.update_me(UserUpdate(nickname="Chef"), user, updater)

    sent_update = updater.update.await_args.args[0]
    assert sent_update.model_dump(exclude_unset=True) == {"nickname": "Chef"}


# ---- change email: request ---------------------------------------------------------------------


def email_request(new_email=NEW_EMAIL, current_password=PASSWORD):
    return request_email_change.RequestEmailChangeRequest(new_email=new_email, current_password=current_password)


@pytest.mark.asyncio
async def test_email_change_request_sends_code_to_new_address_only(session, sent, manager):
    user = make_user()

    response = await request_email_change.request_email_change(email_request(), user, session, manager)

    assert response.requires_current_email_code is False
    assert [(kind, to, purpose) for kind, to, purpose, _ in sent] == [("code", NEW_EMAIL, "email_change")]
    assert session.code_for("email_change").target_email == NEW_EMAIL


@pytest.mark.asyncio
async def test_email_change_request_needs_the_current_password(session, sent, manager):
    user = make_user()

    await expect_http(
        request_email_change.request_email_change(email_request(current_password="wrong"), user, session, manager),
        400,
        "CURRENT_PASSWORD_INVALID",
    )
    await expect_http(
        request_email_change.request_email_change(email_request(current_password=None), user, session, manager),
        400,
        "CURRENT_PASSWORD_REQUIRED",
    )
    assert sent == [] and session.codes == []


@pytest.mark.asyncio
async def test_email_change_request_does_not_reveal_taken_addresses(session, sent, manager):
    user = make_user()
    free = await request_email_change.request_email_change(email_request("free@example.com"), user, session, manager)
    session.codes.clear()
    sent.clear()
    session.taken_emails.add("taken@example.com")

    taken = await request_email_change.request_email_change(email_request("taken@example.com"), user, session, manager)

    assert taken == free
    assert sent == [] and session.codes == []


@pytest.mark.asyncio
async def test_passwordless_email_change_also_needs_a_code_from_the_current_address(session, sent, manager):
    user = make_user(has_password=False)

    response = await request_email_change.request_email_change(
        email_request(current_password=None), user, session, manager
    )

    assert response.requires_current_email_code is True
    assert {(to, purpose) for _, to, purpose, _ in sent} == {(NEW_EMAIL, "email_change"), (EMAIL, "email_change_current")}


@pytest.mark.asyncio
async def test_email_change_request_rejects_same_address_and_showcase(session, sent, manager):
    await expect_http(
        request_email_change.request_email_change(email_request(EMAIL.upper()), make_user(), session, manager),
        400,
        "EMAIL_UNCHANGED",
    )
    await expect_http(
        request_email_change.request_email_change(
            email_request(), make_user(email=SHOWCASE_EMAIL), session, manager
        ),
        403,
        "SHOWCASE_ACCOUNT_PROTECTED",
    )
    assert sent == []


def test_email_change_request_validates_the_address():
    with pytest.raises(ValidationError):
        request_email_change.RequestEmailChangeRequest(new_email="not-an-email")


# ---- change email: confirm ---------------------------------------------------------------------


def confirm_request(code="123456", current_email_code=None, new_email=NEW_EMAIL):
    return confirm_email_change.ConfirmEmailChangeRequest(
        new_email=new_email, code=code, current_email_code=current_email_code
    )


@pytest.mark.asyncio
async def test_confirm_swaps_email_marks_verified_and_notifies_old_address(session, sent):
    user = make_user(google_account=True)
    seed_code(session, user, "email_change", target_email=NEW_EMAIL)

    result = await confirm_email_change.confirm_email_change(confirm_request(), user, session)

    assert result.email == NEW_EMAIL
    assert result.is_verified is True
    assert result.google_account is False
    assert result.token_version == 1
    assert session.codes == []
    assert sent == [("notice", EMAIL, NEW_EMAIL)]


@pytest.mark.asyncio
async def test_confirm_with_wrong_code_changes_nothing(session, sent):
    user = make_user()
    seed_code(session, user, "email_change", target_email=NEW_EMAIL)

    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request(code="999999"), user, session),
        400,
        "ACCOUNT_CODE_INVALID",
    )

    assert user.email == EMAIL and sent == []


@pytest.mark.asyncio
async def test_confirm_code_is_pinned_to_the_address_it_was_sent_to(session, sent):
    user = make_user()
    seed_code(session, user, "email_change", target_email=NEW_EMAIL)

    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request(new_email="other@example.com"), user, session),
        400,
        "ACCOUNT_CODE_INVALID",
    )
    assert user.email == EMAIL


@pytest.mark.asyncio
async def test_passwordless_confirm_needs_both_codes(session, sent):
    user = make_user(has_password=False)
    seed_code(session, user, "email_change", "111111", target_email=NEW_EMAIL)
    seed_code(session, user, "email_change_current", "222222")

    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request("111111"), user, session), 400, "ACCOUNT_CODE_INVALID"
    )
    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request("111111", "000000"), user, session),
        400,
        "ACCOUNT_CODE_INVALID",
    )
    assert user.email == EMAIL and len(session.codes) == 2

    result = await confirm_email_change.confirm_email_change(confirm_request("111111", "222222"), user, session)
    assert result.email == NEW_EMAIL and session.codes == []


@pytest.mark.asyncio
async def test_confirm_refuses_an_address_that_was_taken_in_the_meantime(session, sent):
    user = make_user()
    seed_code(session, user, "email_change", target_email=NEW_EMAIL)
    session.taken_emails.add(NEW_EMAIL)

    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request(), user, session), 409, "EMAIL_UNAVAILABLE"
    )

    assert user.email == EMAIL and session.rollbacks == 1 and sent == []


@pytest.mark.asyncio
async def test_confirm_is_blocked_for_the_showcase_account(session, sent):
    user = make_user(email=SHOWCASE_EMAIL)
    seed_code(session, user, "email_change", target_email=NEW_EMAIL)

    await expect_http(
        confirm_email_change.confirm_email_change(confirm_request(), user, session), 403, "SHOWCASE_ACCOUNT_PROTECTED"
    )
    assert user.email == SHOWCASE_EMAIL


# ---- password ----------------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_change_password_requires_the_current_password(session, manager):
    user = make_user()
    old_hash = user.hashed_password

    body = change_password.ChangePasswordRequest(new_password="a brand new one", current_password="wrong")
    await expect_http(change_password.change_password(body, user, session, manager), 400, "CURRENT_PASSWORD_INVALID")
    body = change_password.ChangePasswordRequest(new_password="a brand new one")
    await expect_http(change_password.change_password(body, user, session, manager), 400, "CURRENT_PASSWORD_REQUIRED")

    assert user.hashed_password == old_hash


@pytest.mark.asyncio
async def test_change_password_stores_a_new_hash_and_timestamp(session, manager):
    user = make_user()

    body = change_password.ChangePasswordRequest(new_password="a brand new one", current_password=PASSWORD)
    await change_password.change_password(body, user, session, manager)

    assert HELPER.verify_and_update("a brand new one", user.hashed_password)[0]
    assert user.has_password is True
    assert user.password_changed_at is not None
    assert user.token_version == 1
    assert session.commits == 1


@pytest.mark.asyncio
async def test_change_password_enforces_length_and_novelty(session, manager):
    user = make_user()

    short = change_password.ChangePasswordRequest(new_password="short", current_password=PASSWORD)
    await expect_http(change_password.change_password(short, user, session, manager), 400, "PASSWORD_TOO_SHORT")
    same = change_password.ChangePasswordRequest(new_password=PASSWORD, current_password=PASSWORD)
    await expect_http(change_password.change_password(same, user, session, manager), 400, "PASSWORD_UNCHANGED")


@pytest.mark.asyncio
async def test_setting_a_first_password_needs_an_emailed_code(session, manager):
    user = make_user(has_password=False)

    no_code = change_password.ChangePasswordRequest(new_password="a brand new one")
    await expect_http(change_password.change_password(no_code, user, session, manager), 400, "ACCOUNT_CODE_INVALID")
    assert user.has_password is False

    seed_code(session, user, "password_set")
    wrong = change_password.ChangePasswordRequest(new_password="a brand new one", code="000000")
    await expect_http(change_password.change_password(wrong, user, session, manager), 400, "ACCOUNT_CODE_INVALID")
    assert user.has_password is False

    right = change_password.ChangePasswordRequest(new_password="a brand new one", code="123456")
    await change_password.change_password(right, user, session, manager)
    assert user.has_password is True and session.codes == []


@pytest.mark.asyncio
async def test_password_endpoint_is_blocked_for_the_showcase_account(session, manager):
    user = make_user(email=SHOWCASE_EMAIL)
    body = change_password.ChangePasswordRequest(new_password="a brand new one", current_password=PASSWORD)

    await expect_http(change_password.change_password(body, user, session, manager), 403, "SHOWCASE_ACCOUNT_PROTECTED")


@pytest.mark.asyncio
async def test_action_code_is_only_for_accounts_without_a_password(session, sent):
    purpose = request_action_code.RequestActionCodeRequest(purpose="account_delete")
    await expect_http(request_action_code.request_action_code(purpose, make_user(), session), 400, "USE_PASSWORD")
    assert sent == []

    await request_action_code.request_action_code(purpose, make_user(has_password=False), session)
    assert [(to, kind) for _, to, kind, _ in sent] == [(EMAIL, "account_delete")]


def test_action_code_purpose_is_restricted():
    with pytest.raises(ValidationError):
        request_action_code.RequestActionCodeRequest(purpose="email_change")


@pytest.mark.asyncio
async def test_action_code_is_blocked_for_the_showcase_account(session, sent):
    purpose = request_action_code.RequestActionCodeRequest(purpose="account_delete")
    await expect_http(
        request_action_code.request_action_code(purpose, make_user(has_password=False, email=SHOWCASE_EMAIL), session),
        403,
        "SHOWCASE_ACCOUNT_PROTECTED",
    )
    assert sent == []


# ---- disconnect Google -------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_disconnect_google_needs_another_way_to_sign_in(session):
    user = make_user(has_password=False, google_account=True)

    await expect_http(disconnect_google.disconnect_google(user, session), 409, "LAST_SIGN_IN_METHOD")
    assert user.google_account is True


@pytest.mark.asyncio
@pytest.mark.parametrize("fallback", [{"has_password": True}, {"has_password": False, "apple_sub": "apple-sub"}])
async def test_disconnect_google_unlinks_when_a_password_or_apple_remains(session, fallback):
    user = make_user(google_account=True, **fallback)

    await disconnect_google.disconnect_google(user, session)
    assert user.google_account is False
    assert user.token_version == 1

    # Idempotent: repeating it is not an error and doesn't sign anyone out again.
    await disconnect_google.disconnect_google(user, session)
    assert user.google_account is False
    assert user.token_version == 1


@pytest.mark.asyncio
async def test_disconnect_google_is_blocked_for_the_showcase_account(session):
    user = make_user(email=SHOWCASE_EMAIL, google_account=True)

    await expect_http(disconnect_google.disconnect_google(user, session), 403, "SHOWCASE_ACCOUNT_PROTECTED")


def _google_identity(monkeypatch, email, nonce=None):
    idinfo = {"email": email}
    monkeypatch.setattr(connect_google, "verify_google_identity", lambda token, cookie: (idinfo, nonce))


@pytest.mark.asyncio
async def test_connect_google_links_the_account_and_lifts_a_disconnect(session, monkeypatch):
    user = make_user()
    user.google_disconnected = True
    _google_identity(monkeypatch, EMAIL.upper())

    await connect_google.connect_google(connect_google.ConnectGoogleRequest(id_token="t"), Response(), user, session)

    assert user.google_account is True
    assert user.google_disconnected is False
    assert user.token_version == 0


@pytest.mark.asyncio
async def test_connect_google_rejects_a_different_google_email(session, monkeypatch):
    user = make_user()
    _google_identity(monkeypatch, "someone-else@example.com")

    await expect_http(
        connect_google.connect_google(connect_google.ConnectGoogleRequest(id_token="t"), Response(), user, session),
        400,
        "GOOGLE_EMAIL_MISMATCH",
    )
    assert user.google_account is False


@pytest.mark.asyncio
async def test_connect_google_is_blocked_for_the_showcase_account(session, monkeypatch):
    user = make_user(email=SHOWCASE_EMAIL)
    _google_identity(monkeypatch, SHOWCASE_EMAIL)

    await expect_http(
        connect_google.connect_google(connect_google.ConnectGoogleRequest(id_token="t"), Response(), user, session),
        403,
        "SHOWCASE_ACCOUNT_PROTECTED",
    )


# ---- delete account ----------------------------------------------------------------------------


@pytest.fixture
def deletion(monkeypatch):
    state = SimpleNamespace(
        detach=AsyncMock(),
        sweep=AsyncMock(),
        manager=SimpleNamespace(delete=AsyncMock(), password_helper=PasswordHelper()),
        tasks=MagicMock(),
    )
    monkeypatch.setattr(delete_me, "_detach_and_notify", state.detach)
    monkeypatch.setattr(delete_me, "delete_orphan_recipes", state.sweep)
    return state


async def run_delete(deletion, session, user, *, body=None, authorization=None):
    await delete_me.delete_me(fake_request(authorization=authorization), deletion.tasks, body, user, session, deletion.manager)


@pytest.mark.asyncio
async def test_delete_requires_the_password(deletion, session):
    user = make_user()

    await expect_http(run_delete(deletion, session, user), 400, "CURRENT_PASSWORD_REQUIRED")
    await expect_http(
        run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(current_password="wrong")),
        400,
        "CURRENT_PASSWORD_INVALID",
    )
    deletion.manager.delete.assert_not_awaited()
    deletion.detach.assert_not_awaited()


@pytest.mark.asyncio
async def test_delete_leaves_every_household_then_removes_the_user_and_orphans(deletion, session):
    user = make_user()
    recipe_id = uuid.uuid4()
    first, second = uuid.uuid4(), uuid.uuid4()
    session.household_ids = [first, second]
    session.authored_recipe_ids = [recipe_id]

    await run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(current_password=PASSWORD))

    assert [call.args[2] for call in deletion.detach.await_args_list] == [first, second]
    deletion.manager.delete.assert_awaited_once_with(user)
    deletion.sweep.assert_awaited_once_with(session, [recipe_id])


@pytest.mark.asyncio
async def test_passwordless_delete_needs_a_fresh_emailed_code(deletion, session):
    user = make_user(has_password=False)

    await expect_http(
        run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(code="123456")),
        400,
        "ACCOUNT_CODE_INVALID",
    )
    seed_code(session, user, "account_delete")
    await expect_http(
        run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(code="000000")),
        400,
        "ACCOUNT_CODE_INVALID",
    )
    deletion.manager.delete.assert_not_awaited()

    await run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(code="123456"))
    deletion.manager.delete.assert_awaited_once_with(user)
    assert session.codes == []


@pytest.mark.asyncio
async def test_code_for_another_purpose_cannot_delete_the_account(deletion, session):
    user = make_user(has_password=False)
    seed_code(session, user, "password_set")

    await expect_http(
        run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(code="123456")),
        400,
        "ACCOUNT_CODE_INVALID",
    )
    deletion.manager.delete.assert_not_awaited()


@pytest.mark.asyncio
async def test_delete_is_blocked_for_the_showcase_account(deletion, session):
    user = make_user(email=SHOWCASE_EMAIL)

    await expect_http(
        run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(current_password=PASSWORD)),
        403,
        "SHOWCASE_ACCOUNT_PROTECTED",
    )
    deletion.manager.delete.assert_not_awaited()
    deletion.detach.assert_not_awaited()


@pytest.mark.asyncio
async def test_legacy_mobile_bare_delete_is_still_accepted_with_a_bearer_token(deletion, session):
    user = make_user()

    await run_delete(deletion, session, user, authorization="Bearer abc")
    deletion.manager.delete.assert_awaited_once_with(user)


@pytest.mark.asyncio
async def test_bearer_delete_with_wrong_credentials_is_not_a_legacy_request(deletion, session):
    user = make_user()
    body = delete_me.DeleteAccountRequest(current_password="wrong")

    await expect_http(
        run_delete(deletion, session, user, body=body, authorization="Bearer abc"), 400, "CURRENT_PASSWORD_INVALID"
    )
    deletion.manager.delete.assert_not_awaited()


@pytest.mark.asyncio
async def test_duplicate_delete_after_the_account_is_gone_is_harmless(deletion, session):
    user = make_user()
    deletion.manager.delete = AsyncMock(side_effect=SQLAlchemyError("already deleted"))
    session.user_lookup = None  # the account no longer exists

    await run_delete(deletion, session, user, body=delete_me.DeleteAccountRequest(current_password=PASSWORD))

    assert session.rollbacks == 1


# ---- household handover (used by account deletion) ---------------------------------------------


def _handover_session(members, leaving):
    result = MagicMock()
    result.scalars.return_value.unique.return_value.all.return_value = []
    result.scalars.return_value.all.return_value = members
    session = MagicMock()
    session.execute = AsyncMock(return_value=result)
    session.get = AsyncMock(side_effect=lambda model, key: leaving if model is HouseholdMember else None)
    session.scalar = AsyncMock(return_value=None)
    session.delete = AsyncMock()
    session.flush = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_deleting_the_only_admin_promotes_the_longest_standing_member(monkeypatch):
    monkeypatch.setattr(households_common, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(households_common, "delete_orphan_recipes", AsyncMock())
    household_id = uuid.uuid4()
    leaving = HouseholdMember(household_id=household_id, user_id=uuid.uuid4(), role="admin", joined_at=datetime(2024, 1, 1))
    newer = HouseholdMember(household_id=household_id, user_id=uuid.uuid4(), role="member", joined_at=datetime(2025, 6, 1))
    oldest = HouseholdMember(household_id=household_id, user_id=uuid.uuid4(), role="member", joined_at=datetime(2024, 3, 1))
    session = _handover_session([newer, oldest], leaving)

    await households_common._detach_member(session, household_id, leaving.user_id)

    assert oldest.role == "admin" and newer.role == "member"


@pytest.mark.asyncio
async def test_deleting_the_only_member_wipes_the_household(monkeypatch):
    wipe = AsyncMock()
    monkeypatch.setattr(households_common, "_wipe_if_empty", wipe)
    household_id = uuid.uuid4()
    leaving = HouseholdMember(household_id=household_id, user_id=uuid.uuid4(), role="admin", joined_at=datetime(2024, 1, 1))
    session = _handover_session([], leaving)

    await households_common._detach_member(session, household_id, leaving.user_id)

    wipe.assert_awaited_once_with(session, household_id)
