import logging

import httpx
import pytest
from pydantic import ValidationError

from api import logging_config
from api.config import Settings

NOISY_LOGGERS = ("httpcore", "hpack", "httpx")


@pytest.fixture
def isolated_logging():
    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    levels = {name: logging.getLogger(name).level for name in NOISY_LOGGERS}
    root.handlers.clear()
    root.setLevel(logging.WARNING)
    for name in NOISY_LOGGERS:
        logging.getLogger(name).setLevel(logging.NOTSET)
    yield root
    for handler in root.handlers[:]:
        root.removeHandler(handler)
    for handler in handlers:
        root.addHandler(handler)
    root.setLevel(level)
    for name, saved in levels.items():
        logging.getLogger(name).setLevel(saved)


def configure(monkeypatch, level):
    monkeypatch.setattr(logging_config, "settings", Settings(_env_file=None, log_level=level))
    logging.getLogger().handlers.clear()  # pytest re-adds its capture handler for each phase; fixture restores
    logging_config.configure_logging()


def test_default_level_is_info(monkeypatch):
    monkeypatch.delenv("LOG_LEVEL", raising=False)
    assert Settings(_env_file=None).log_level == "INFO"


@pytest.mark.parametrize("raw, expected", [("debug", "DEBUG"), (" Warning ", "WARNING"), ("", "INFO"), ("   ", "INFO")])
def test_level_parsing(raw, expected):
    assert Settings(_env_file=None, log_level=raw).log_level == expected


def test_empty_env_var_does_not_crash(monkeypatch):
    monkeypatch.setenv("LOG_LEVEL", "")
    assert Settings(_env_file=None).log_level == "INFO"


def test_invalid_level_is_rejected():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, log_level="LOUD")


def test_root_level_comes_from_settings(monkeypatch, isolated_logging):
    configure(monkeypatch, "ERROR")
    assert isolated_logging.level == logging.ERROR


@pytest.mark.parametrize("level", ["DEBUG", "INFO"])
def test_httpcore_and_hpack_never_debug(monkeypatch, isolated_logging, level):
    configure(monkeypatch, level)
    for name in ("httpcore", "hpack"):
        assert not logging.getLogger(name).isEnabledFor(logging.DEBUG)
        assert logging.getLogger(name).isEnabledFor(logging.INFO)


@pytest.mark.parametrize("level", ["DEBUG", "INFO"])
def test_httpx_only_warning_and_above(monkeypatch, isolated_logging, level):
    configure(monkeypatch, level)
    assert not logging.getLogger("httpx").isEnabledFor(logging.INFO)
    assert logging.getLogger("httpx").isEnabledFor(logging.WARNING)


def test_root_debug_level_is_kept(monkeypatch, isolated_logging):
    configure(monkeypatch, "DEBUG")
    assert isolated_logging.level == logging.DEBUG


def test_noisy_loggers_respect_higher_level(monkeypatch, isolated_logging):
    configure(monkeypatch, "ERROR")
    for name in NOISY_LOGGERS:
        assert logging.getLogger(name).level == logging.ERROR


@pytest.mark.asyncio
async def test_httpx_request_does_not_log_device_token(monkeypatch, isolated_logging):
    configure(monkeypatch, "DEBUG")
    token = "fake-device-token-0123456789abcdef"
    records = []

    class Collect(logging.Handler):
        def emit(self, record):
            records.append(record.getMessage())

    isolated_logging.addHandler(Collect())
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda request: httpx.Response(200))) as client:
        await client.post(f"https://api.push.apple.com/3/device/{token}")

    assert not any(token in message for message in records)
