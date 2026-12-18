import pytest

from api.single_worker import detect_worker_count, ensure_single_worker

CMD = ["uvicorn", "api.main:app"]


@pytest.mark.parametrize(
    ("argv", "environ", "expected"),
    [
        (CMD, {}, 1),
        (CMD + ["--workers", "4"], {}, 4),
        (CMD + ["--workers=3"], {}, 3),
        (CMD + ["--workers", "2", "--workers=5"], {}, 5),
        (CMD + ["--workers=5", "--workers", "2"], {}, 2),
        (CMD + ["--workers", "1"], {"WEB_CONCURRENCY": "4", "UVICORN_WORKERS": "4"}, 1),
        (CMD, {"UVICORN_WORKERS": "2", "WEB_CONCURRENCY": "4"}, 2),
        (CMD, {"WEB_CONCURRENCY": "4"}, 4),
        (CMD, {"UVICORN_WORKERS": "", "WEB_CONCURRENCY": "3"}, 3),
        (CMD, {"UVICORN_WORKERS": "abc", "WEB_CONCURRENCY": "3"}, 3),
        (CMD, {"WEB_CONCURRENCY": "abc"}, 1),
        (CMD + ["--workers", "abc"], {"WEB_CONCURRENCY": "3"}, 3),
        (CMD + ["--workers"], {}, 1),
        (CMD + ["--workers", "4", "--reload"], {"WEB_CONCURRENCY": "4"}, 1),
    ],
)
def test_detect_worker_count(argv, environ, expected):
    assert detect_worker_count(argv, environ) == expected


@pytest.mark.parametrize(
    ("argv", "environ"),
    [
        (CMD + ["--workers", "4"], {}),
        (CMD, {"WEB_CONCURRENCY": "4"}),
        (CMD, {"UVICORN_WORKERS": "2"}),
    ],
)
def test_ensure_single_worker_raises_for_multiple(argv, environ):
    with pytest.raises(RuntimeError, match="exactly one"):
        ensure_single_worker(argv, environ)


@pytest.mark.parametrize(
    ("argv", "environ"),
    [
        (CMD, {}),
        (CMD + ["--workers", "1"], {"WEB_CONCURRENCY": "4"}),
    ],
)
def test_ensure_single_worker_allows_one(argv, environ):
    ensure_single_worker(argv, environ)
