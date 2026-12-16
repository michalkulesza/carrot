"""Consent coverage for endpoints split into one-file-per-route packages: masking, gate order, household handoff."""

import inspect
import uuid
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi.routing import APIRoute

from api import main
from api.models import Recipe
from api.routes.households import common as households_common
from api.routes.meal_plan.next_day import get_next_meal_plan_day
from api.routes.meal_plan.next_entry import get_next_meal_plan_entry
from api.services import ai_consent

RECIPE_SHAPES = ("RecipeOut", "MealPlanEntryOut", "PublicRecipeOut")


def _api_routes():
    return [route for route in main.app.routes if isinstance(route, APIRoute)]


def _dependency_names(route: APIRoute) -> list[str]:
    return [getattr(dependency.dependency, "__name__", "") for dependency in route.dependencies]


def test_every_route_returning_recipes_or_plan_entries_masks_held_allergen_checks():
    unmasked = []
    for route in _api_routes():
        if not any(shape in str(route.response_model) for shape in RECIPE_SHAPES):
            continue
        source = inspect.getsource(route.endpoint)
        if "ai_consent.mask_" not in source and "ai_consent.display_allergen_status" not in source:
            unmasked.append(f"{sorted(route.methods)} {route.path}")

    assert unmasked == []


def test_the_consent_check_runs_before_any_quota_dependency():
    gated = [route for route in _api_routes() if "require_ai_consent" in _dependency_names(route)]

    assert gated, "no route is gated"
    for route in gated:
        assert _dependency_names(route)[0] == "require_ai_consent", route.path


def test_the_gated_ai_routes_are_exactly_the_user_initiated_ones():
    gated = {route.path.removeprefix("/api") for route in _api_routes() if "require_ai_consent" in _dependency_names(route)}

    assert gated == {
        "/imports/jobs/{job_id}/retry",
        "/imports/jobs/{job_id}/import-anyway",
        "/imports/jobs/{job_id}/captured-html",
        "/recipes/{recipe_id}/substitutes",
        "/recipes/{recipe_id}/linked-recipes",
    }


def _entry(day: date):
    return SimpleNamespace(id=uuid.uuid4(), date=day, recipe=None, text="Pizza", shopped_at=None)


@pytest.mark.asyncio
async def test_next_entry_masks_its_result(monkeypatch):
    spy = AsyncMock(side_effect=lambda _session, entries: entries)
    monkeypatch.setattr(ai_consent, "mask_entries", spy)
    result = Mock()
    result.scalar_one_or_none.return_value = _entry(date(2026, 7, 14))
    session = SimpleNamespace(execute=AsyncMock(return_value=result))

    response = await get_next_meal_plan_entry("2026-07-14", SimpleNamespace(id=uuid.uuid4()), session, uuid.uuid4())

    spy.assert_awaited_once()
    assert response is spy.await_args.args[1][0]


@pytest.mark.asyncio
async def test_next_day_masks_its_result(monkeypatch):
    spy = AsyncMock(side_effect=lambda _session, entries: entries)
    monkeypatch.setattr(ai_consent, "mask_entries", spy)
    scalars = Mock()
    scalars.all.return_value = [_entry(date(2026, 7, 14))]
    result = Mock()
    result.scalars.return_value = scalars
    session = SimpleNamespace(execute=AsyncMock(return_value=result))

    response = await get_next_meal_plan_day("2026-07-14", SimpleNamespace(id=uuid.uuid4()), session, uuid.uuid4())

    spy.assert_awaited_once()
    assert response == spy.await_args.args[1]


class _Empty:
    def all(self):
        return []

    def __iter__(self):
        return iter([])


class _LeaveSession:
    """Just enough of a session for `_detach_member` with one remaining member and one authored recipe."""

    def __init__(self, authored: list[Recipe], remaining):
        self.authored, self.remaining, self.added = authored, remaining, []

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        for obj in self.added:
            if isinstance(obj, Recipe) and obj.id is None:
                obj.id = uuid.uuid4()

    async def execute(self, statement):
        sql = str(statement)
        if "FROM recipes JOIN recipe_households" in sql:
            return SimpleNamespace(scalars=lambda: SimpleNamespace(unique=lambda: SimpleNamespace(all=lambda: self.authored)))
        if "FROM household_members" in sql:
            return SimpleNamespace(scalars=lambda: SimpleNamespace(all=lambda: self.remaining))
        return _Empty()

    async def get(self, *_args):
        return None

    async def scalar(self, *_args):
        return None


async def _leave(monkeypatch, consent):
    monkeypatch.setattr(ai_consent, "user_consent", AsyncMock(return_value=consent))
    embed, checks = AsyncMock(), AsyncMock()
    monkeypatch.setattr(households_common, "queue_recipe_embedding", embed)
    monkeypatch.setattr(households_common, "ensure_allergen_checks", checks)
    monkeypatch.setattr(households_common, "_link_recipe_to_household", AsyncMock())
    monkeypatch.setattr(households_common, "delete_orphan_recipes", AsyncMock())
    author = uuid.uuid4()
    recipe = Recipe(
        id=uuid.uuid4(), author_id=author, title="Soup", servings=2, components=[], allergen_status="checking",
        allergens_complete=False, taxonomy_version=1,
    )
    other = SimpleNamespace(user_id=uuid.uuid4(), role="admin", joined_at=date(2026, 1, 1))
    session = _LeaveSession([recipe], [other])

    await households_common._detach_member(session, uuid.uuid4(), author)

    [copy] = [obj for obj in session.added if isinstance(obj, Recipe)]
    return copy, embed, checks


@pytest.mark.asyncio
async def test_leaving_user_who_declined_does_not_send_their_recipes_to_gemini(monkeypatch):
    copy, embed, checks = await _leave(monkeypatch, False)

    embed.assert_not_awaited()
    checks.assert_not_awaited()
    assert copy.allergen_status == ai_consent.HELD_STATUS  # not left "checking" forever


@pytest.mark.asyncio
@pytest.mark.parametrize("consent", [True, None])
async def test_leaving_user_who_agreed_or_was_not_asked_keeps_the_normal_checks(monkeypatch, consent):
    copy, embed, checks = await _leave(monkeypatch, consent)

    embed.assert_awaited_once()
    checks.assert_awaited_once()
    assert copy.allergen_status == "checking"
