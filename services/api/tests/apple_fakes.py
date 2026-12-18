"""An in-memory stand-in for the database and the pieces around it, shared by the Apple sign-in tests.

FakeSession understands exactly the statements the Apple code issues (select/update/delete on
users and pending_apple_logins, and the pending-login upsert) and keeps commit/rollback semantics.
"""

from __future__ import annotations

import hashlib
import time
import uuid
from datetime import datetime
from operator import eq, gt, le
from types import SimpleNamespace
from typing import Any

import jwt
from fastapi import FastAPI, HTTPException
from fastapi_users.exceptions import UserAlreadyExists
from sqlalchemy import Delete, Insert, Select, Update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.sql import operators
from sqlalchemy.sql.elements import BooleanClauseList, Grouping, Null

from api.database import get_async_session
from api.models import PendingAppleLogin
from api.users import User, current_active_user, get_user_manager

BUNDLE_ID = "com.kulesza.carrot"
ISSUER = "https://appleid.apple.com"
RAW_NONCE = "raw-nonce-value"


def apple_token(key, *, sub: str, aud: str = BUNDLE_ID, nonce: str = RAW_NONCE, **extra: Any) -> str:
    claims = {
        "iss": ISSUER,
        "aud": aud,
        "sub": sub,
        "iat": int(time.time()),
        "exp": int(time.time()) + 600,
        "nonce": hashlib.sha256(nonce.encode()).hexdigest(),
        **extra,
    }
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "test"})


def make_user(email: str = "person@example.com", **overrides: Any) -> SimpleNamespace:
    values = dict(
        id=uuid.uuid4(),
        email=email,
        nickname=None,
        is_active=True,
        is_verified=True,
        has_password=False,
        hashed_password="secret-password",
        token_version=0,
        apple_sub=None,
        apple_refresh_token=None,
    )
    values.update(overrides)
    return SimpleNamespace(**values)


def _matches(row: Any, clause: Any) -> bool:
    if isinstance(clause, Grouping):
        return _matches(row, clause.element)
    if isinstance(clause, BooleanClauseList):
        results = [_matches(row, part) for part in clause.clauses]
        return all(results) if clause.operator is operators.and_ else any(results)
    value = getattr(row, clause.left.key)
    if isinstance(clause.right, Null):
        return (value is None) == (clause.operator is operators.is_)
    other = clause.right.value
    return {eq: lambda: value == other, gt: lambda: value > other, le: lambda: value <= other}[clause.operator]()


class FakeResult:
    def __init__(self, rows: list) -> None:
        self.rows = rows

    def scalar_one_or_none(self):
        return self.rows[0] if self.rows else None


class FakeSession:
    def __init__(self) -> None:
        self.users: list[SimpleNamespace] = []
        self.pending: list[SimpleNamespace] = []
        self.commits = 0
        self.rollbacks = 0
        self.fail_next_user_update = False
        self._saved = self._snapshot()

    def _snapshot(self):
        return [
            (rows, [(row, dict(vars(row))) for row in rows])
            for rows in (self.users, self.pending)
        ]

    async def commit(self) -> None:
        self.commits += 1
        self._saved = self._snapshot()

    async def rollback(self) -> None:
        self.rollbacks += 1
        for rows, saved in self._saved:
            rows[:] = [row for row, _ in saved]
            for row, values in saved:
                vars(row).clear()
                vars(row).update(values)

    def table(self, entity) -> list:
        return self.users if entity is User else self.pending

    async def execute(self, statement: Any) -> FakeResult:
        if isinstance(statement, Select):
            rows = self.table(statement.column_descriptions[0]["entity"])
            return FakeResult([row for row in rows if _matches(row, statement.whereclause)])
        if isinstance(statement, Delete):
            rows = self.table(PendingAppleLogin if statement.table.name == "pending_apple_logins" else User)
            rows[:] = [row for row in rows if not _matches(row, statement.whereclause)]
            return FakeResult([])
        if isinstance(statement, Update):
            return self._update_user(statement)
        if isinstance(statement, Insert):
            return self._upsert_pending(statement)
        raise AssertionError(f"unexpected statement {statement}")

    def _update_user(self, statement: Update) -> FakeResult:
        values = {column.key: value.value for column, value in statement._values.items()}
        if self.fail_next_user_update:
            self.fail_next_user_update = False
            raise IntegrityError("UPDATE users", {}, Exception("unique"))
        hits = [row for row in self.users if _matches(row, statement.whereclause)]
        new_sub = values.get("apple_sub")
        if hits and new_sub and any(o.apple_sub == new_sub and o is not hits[0] for o in self.users):
            raise IntegrityError("UPDATE users", {}, Exception("unique"))
        for row in hits:
            vars(row).update(values)
        return FakeResult([row.id for row in hits])

    def _upsert_pending(self, statement: Insert) -> FakeResult:
        values = {column.key: value.value for column, value in statement._values.items()}
        existing = next((row for row in self.pending if row.apple_sub == values["apple_sub"]), None)
        if existing is None:
            self.pending.append(SimpleNamespace(**values))
        else:
            new_name = values.pop("full_name")
            values.pop("id")
            vars(existing).update(values, full_name=new_name if new_name is not None else existing.full_name)
        return FakeResult([])


class FakePasswordHelper:
    def verify_and_update(self, password: str, hashed: str):
        return password == hashed, None


class FakeUserManager:
    def __init__(self, session: FakeSession) -> None:
        self.session = session
        self.password_helper = FakePasswordHelper()
        self.create_error: Exception | None = None

    async def create(self, user_create):
        if self.create_error is not None:
            raise self.create_error
        if any(user.email == user_create.email for user in self.session.users):
            raise UserAlreadyExists()
        user = make_user(user_create.email, nickname=user_create.nickname)
        self.session.users.append(user)
        await self.session.commit()
        return user


def build_app(session: FakeSession, manager: FakeUserManager, current: dict) -> FastAPI:
    from api.routes.apple import router as apple_router
    from api.routes.users import connect_apple, connect_pending_apple

    app = FastAPI()
    app.include_router(apple_router, prefix="/api/auth")
    app.include_router(connect_apple.router, prefix="/api/users")
    app.include_router(connect_pending_apple.router, prefix="/api/users")

    async def get_session():
        yield session

    def signed_in_user():
        if current.get("user") is None:
            raise HTTPException(status_code=401, detail="Unauthorized")
        return current["user"]

    app.dependency_overrides[get_async_session] = get_session
    app.dependency_overrides[get_user_manager] = lambda: manager
    app.dependency_overrides[current_active_user] = signed_in_user
    return app


def naive_utc_now() -> datetime:
    return datetime.utcnow()




def session_token(user, *, auth_time: float | None = None, kind: str | None = "bearer", tv: int | None = None) -> str:
    """A signed session token of `user`, whose session began at `auth_time` (default: now)."""
    from fastapi_users.jwt import generate_jwt

    from api.auth_cookie import JWT_AUDIENCE
    from api.signing_keys import SESSION, derive_key

    claims = {
        "sub": str(user.id),
        "aud": JWT_AUDIENCE,
        "tv": user.token_version if tv is None else tv,
        "auth_time": int(time.time() if auth_time is None else auth_time),
    }
    if kind:
        claims["kind"] = kind
    return generate_jwt(claims, derive_key(SESSION), 3600)


def make_world(monkeypatch, key) -> SimpleNamespace:
    from fastapi.testclient import TestClient

    from api import apple_verify
    from api.routes.apple import common, login
    from api.services import apple_accounts

    session = FakeSession()
    manager = FakeUserManager(session)
    current: dict = {"user": None}
    exchanges: list = []

    async def exchange(code, client_id=None):
        exchanges.append((code, client_id))
        return f"refresh-{code}"

    async def no_invitations(session, user):
        return None

    monkeypatch.setattr(
        apple_verify._jwks_client, "get_signing_key_from_jwt", lambda token: SimpleNamespace(key=key.public_key())
    )
    monkeypatch.setattr(login, "exchange_authorization_code", exchange)
    monkeypatch.setattr(common, "exchange_authorization_code", exchange)
    monkeypatch.setattr(apple_accounts, "claim_email_invitations", no_invitations)
    client = TestClient(build_app(session, manager, current))
    return SimpleNamespace(session=session, manager=manager, current=current, exchanges=exchanges, client=client, key=key)
