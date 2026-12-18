import uuid
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from api import main
from api.rate_limit import Limit
from api.routes import proxy
from api import user_limits
from api.user_limits import IMAGE_PROXY, IMPORTS, LIMITS, enforce_user_limits, enforce_user_quota


def request(ip="203.0.113.5"):
    return SimpleNamespace(client=SimpleNamespace(host=ip), headers={})


def test_per_user_limit_returns_429_with_retry_after_and_isolates_users():
    user, other = uuid.uuid4(), uuid.uuid4()
    burst = LIMITS[IMPORTS].per_user[0]
    for index in range(burst.count):
        enforce_user_limits(IMPORTS, request(f"198.51.100.{index}"), user)

    with pytest.raises(HTTPException) as exc:
        enforce_user_limits(IMPORTS, request("192.0.2.200"), user)
    assert exc.value.status_code == 429
    assert 0 < int(exc.value.headers["Retry-After"]) <= burst.window_seconds
    enforce_user_limits(IMPORTS, request("192.0.2.201"), other)


def test_per_ip_limit_applies_across_users(monkeypatch):
    monkeypatch.setitem(LIMITS, "t", user_limits.UserLimits(per_user=(Limit(100, 60),), per_ip=(Limit(2, 60),)))
    enforce_user_limits("t", request(), uuid.uuid4())
    enforce_user_limits("t", request(), uuid.uuid4())
    with pytest.raises(HTTPException) as exc:
        enforce_user_limits("t", request(), uuid.uuid4())
    assert exc.value.status_code == 429


def test_rejected_calls_are_not_counted(monkeypatch):
    monkeypatch.setitem(LIMITS, "t", user_limits.UserLimits(per_user=(Limit(1, 60),), per_ip=(Limit(1000, 60),)))
    user = uuid.uuid4()
    enforce_user_limits("t", request(), user)
    for _ in range(3):
        with pytest.raises(HTTPException):
            enforce_user_limits("t", request(), user)


def test_showcase_caps_still_apply_on_top(monkeypatch):
    from api.showcase_limits import AI_BUCKET, BUCKETS, BucketLimits
    from api.users import SHOWCASE_EMAIL

    monkeypatch.setitem(BUCKETS, AI_BUCKET, BucketLimits(per_ip=(Limit(1, 60),), per_account=(Limit(100, 60),)))
    showcase = SimpleNamespace(id=uuid.uuid4(), email=SHOWCASE_EMAIL)
    regular = SimpleNamespace(id=uuid.uuid4(), email="cook@example.com")

    enforce_user_quota("search", request(), showcase, AI_BUCKET)
    with pytest.raises(HTTPException) as exc:
        enforce_user_quota("search", request(), showcase, AI_BUCKET)
    assert exc.value.detail == "showcase_rate_limited"
    for _ in range(3):
        enforce_user_quota("search", request("192.0.2.9"), regular, AI_BUCKET)


@pytest.mark.asyncio
async def test_image_proxy_is_limited_per_user():
    user = SimpleNamespace(id=uuid.uuid4())
    count = LIMITS[IMAGE_PROXY].per_user[0].count
    for _ in range(count):
        await proxy._authorize(request(), "https://x/a.png", user=user)
    with pytest.raises(HTTPException) as exc:
        await proxy._authorize(request(), "https://x/a.png", user=user)
    assert exc.value.status_code == 429


def _route_dependency_names(path, method):
    route = next(r for r in main.app.routes if getattr(r, "path", None) == path and method in r.methods)
    return [d.call.__qualname__ for d in route.dependant.dependencies]


@pytest.mark.parametrize("path,method", [
    ("/api/recipes/search", "GET"),
    ("/api/recipes/{recipe_id}/substitutes", "POST"),
    ("/api/images/thumbnail", "POST"),
    ("/api/imports/jobs/{job_id}/retry", "POST"),
    ("/api/imports/jobs/{job_id}/import-anyway", "POST"),
    ("/api/imports/jobs/{job_id}/captured-html", "POST"),
])
def test_costly_routes_have_user_quota(path, method):
    assert any("user_quota" in name for name in _route_dependency_names(path, method))
