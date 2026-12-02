from contextlib import asynccontextmanager
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from api.services import conversion_bootstrap

pytestmark = pytest.mark.asyncio


class _Result:
    def __init__(self, value):
        self._value = value

    def scalar_one(self):
        return self._value

    def scalar_one_or_none(self):
        return self._value


class _Connection:
    def __init__(self, *, locked=True, empty=False, digest=None):
        self.locked, self.empty, self.digest = locked, empty, digest
        self.statements: list[str] = []

    async def execute(self, statement, params=None):
        sql = str(statement)
        self.statements.append(sql)
        if "to_regclass" in sql:
            return _Result(True)
        if "pg_try_advisory_lock" in sql:
            return _Result(self.locked)
        if "NOT EXISTS" in sql:
            return _Result(self.empty)
        if "SELECT value FROM conversion_seed_state" in sql:
            return _Result(self.digest)
        if "INSERT INTO conversion_seed_state" in sql:
            self.digest = params["value"]
        return _Result(None)

    async def commit(self):
        pass


@pytest.fixture
def harness(monkeypatch):
    def install(connection):
        @asynccontextmanager
        async def connect():
            yield connection

        monkeypatch.setattr(conversion_bootstrap, "engine", SimpleNamespace(connect=connect))
        mocks = {
            "full": AsyncMock(), "curated": AsyncMock(), "backfill": AsyncMock(return_value=3),
        }
        monkeypatch.setattr(conversion_bootstrap.fdc_seed, "seed_from_release", mocks["full"])
        monkeypatch.setattr(conversion_bootstrap.fdc_seed, "seed_curated_conversions", mocks["curated"])
        monkeypatch.setattr(conversion_bootstrap.fdc_seed, "seed_digest", lambda: "digest-1")
        monkeypatch.setattr(conversion_bootstrap, "backfill_unit_variants", mocks["backfill"])
        reports = []
        monkeypatch.setattr(conversion_bootstrap, "report_service_failure", lambda op, **kw: reports.append((op, kw)))
        mocks["reports"] = reports
        return mocks
    return install


async def test_empty_tables_run_full_seed_then_backfill_and_store_digest(harness):
    connection = _Connection(empty=True)
    mocks = harness(connection)

    await conversion_bootstrap.bootstrap_conversions()

    mocks["full"].assert_awaited_once()
    mocks["curated"].assert_not_awaited()
    mocks["backfill"].assert_awaited_once_with()
    assert connection.digest == "digest-1"
    assert any("pg_advisory_unlock" in sql for sql in connection.statements)


async def test_seeded_tables_with_same_digest_do_nothing(harness):
    connection = _Connection(digest="digest-1")
    mocks = harness(connection)

    await conversion_bootstrap.bootstrap_conversions()

    mocks["full"].assert_not_awaited()
    mocks["curated"].assert_not_awaited()
    mocks["backfill"].assert_not_awaited()


async def test_changed_seed_file_upserts_curated_rows_only(harness):
    connection = _Connection(digest="old")
    mocks = harness(connection)

    await conversion_bootstrap.bootstrap_conversions()

    mocks["full"].assert_not_awaited()
    mocks["curated"].assert_awaited_once()
    mocks["backfill"].assert_awaited_once()
    assert connection.digest == "digest-1"


async def test_lock_held_elsewhere_skips(harness):
    connection = _Connection(locked=False, empty=True)
    mocks = harness(connection)

    await conversion_bootstrap.bootstrap_conversions()

    mocks["full"].assert_not_awaited()
    assert not any("pg_advisory_unlock" in sql for sql in connection.statements)


async def test_download_failure_is_reported_and_retried_next_start(harness):
    connection = _Connection(empty=True)
    mocks = harness(connection)
    mocks["full"].side_effect = OSError("unreachable")

    await conversion_bootstrap.bootstrap_conversions()

    assert mocks["reports"] and mocks["reports"][0][0] == "conversion_bootstrap"
    mocks["backfill"].assert_not_awaited()
    assert connection.digest is None
    assert any("pg_advisory_unlock" in sql for sql in connection.statements)
