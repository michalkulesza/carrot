import os
import subprocess
import sys

import pytest

DOCS_PATHS = ("/docs", "/docs/oauth2-redirect", "/redoc", "/openapi.json")

# The app is built at import time, so each environment needs its own interpreter.
_PRINT_STATUSES = """
import sys
from fastapi.testclient import TestClient
from api.main import app
client = TestClient(app)
print("STATUSES", *(client.get(path).status_code for path in sys.argv[1:]))
"""


def _statuses(environment: str) -> list[int]:
    result = subprocess.run(
        [sys.executable, "-c", _PRINT_STATUSES, *DOCS_PATHS, "/healthz"],
        env={**os.environ, "SENTRY_ENVIRONMENT": environment, "SENTRY_DSN": ""},
        capture_output=True,
        text=True,
        timeout=120,
    )
    assert result.returncode == 0, result.stderr
    line = next(line for line in result.stdout.splitlines() if line.startswith("STATUSES"))
    return [int(status) for status in line.split()[1:]]


@pytest.mark.parametrize("environment", ["production", "staging"])
def test_api_docs_are_off_when_deployed(environment: str) -> None:
    assert _statuses(environment) == [404, 404, 404, 404, 200]


def test_api_docs_are_available_in_development() -> None:
    assert _statuses("development") == [200, 200, 200, 200, 200]
