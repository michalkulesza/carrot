import uuid
from datetime import date, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from fastapi import BackgroundTasks
from pydantic import ValidationError
from sqlalchemy.dialects import postgresql

from api.models import MAX_BULK_RECIPE_IDS, RecipeHouseholdsAddRequest, RecipeHouseholdsMoveRequest
from api.routes import recipes
from api.routes.recipes import add_to_household, common, move_to_household, planned_days
from api.routes.context import get_scope_key


def _sql(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect()))


class RecordingSession:
    def __init__(self, accessible_ids=None):
        self.statements: list = []
        self.accessible_ids = accessible_ids
        self.committed = False

    async def execute(self, statement):
        self.statements.append(statement)
        return [(recipe_id,) for recipe_id in self.accessible_ids or []]

    async def flush(self):
        pass

    async def commit(self):
        self.committed = True

    def sql(self) -> list[str]:
        return [_sql(statement) for statement in self.statements]


@pytest.fixture
def deps(monkeypatch):
    member_ids = {uuid.uuid4(), uuid.uuid4(), uuid.uuid4()}
    deps = SimpleNamespace(
        members=member_ids,
        linked=AsyncMock(return_value={}),
        accessible=AsyncMock(),
        allergens=AsyncMock(),
        publish=AsyncMock(),
    )
    for module in (add_to_household, move_to_household):
        monkeypatch.setattr(module, "_user_household_ids", AsyncMock(return_value=member_ids))
        monkeypatch.setattr(module, "_require_accessible_recipes", deps.accessible)
        monkeypatch.setattr(module, "ensure_allergen_checks", deps.allergens)
    monkeypatch.setattr(common, "_get_household_ids_map", deps.linked)
    monkeypatch.setattr(common.broadcaster, "publish", deps.publish)
    return deps


def _user():
    return SimpleNamespace(id=uuid.uuid4())


def _published_scopes(publish: AsyncMock) -> set[str]:
    return {call.args[0] for call in publish.await_args_list}


@pytest.mark.asyncio
async def test_add_links_recipes_idempotently_and_notifies_target(deps) -> None:
    target, *_ = deps.members
    recipe_ids = [uuid.uuid4(), uuid.uuid4()]
    session = RecordingSession()

    await add_to_household.add_recipes_to_household(
        body=RecipeHouseholdsAddRequest(recipe_ids=recipe_ids, household_id=target), user=_user(), background_tasks=BackgroundTasks(), session=session,
    )

    [insert_sql] = session.sql()
    assert "INSERT INTO recipe_households" in insert_sql
    assert "ON CONFLICT (recipe_id, household_id) DO NOTHING" in insert_sql
    deps.allergens.assert_awaited_once_with(session, recipe_ids)
    assert session.committed
    assert _published_scopes(deps.publish) == {get_scope_key("recipes", uuid.uuid4(), target)}
    assert deps.publish.await_count == len(recipe_ids)


@pytest.mark.asyncio
async def test_add_notifies_households_the_recipes_already_belong_to(deps) -> None:
    target, existing, _ = deps.members
    recipe_id = uuid.uuid4()
    deps.linked.return_value = {recipe_id: [existing]}

    await add_to_household.add_recipes_to_household(
        body=RecipeHouseholdsAddRequest(recipe_ids=[recipe_id], household_id=target),
        user=_user(), background_tasks=BackgroundTasks(),
        session=RecordingSession(),
    )

    assert _published_scopes(deps.publish) == {
        get_scope_key("recipes", uuid.uuid4(), target),
        get_scope_key("recipes", uuid.uuid4(), existing),
    }


@pytest.mark.asyncio
async def test_add_rejects_non_member_household(deps) -> None:
    session = RecordingSession()

    with pytest.raises(HTTPException) as exc_info:
        await add_to_household.add_recipes_to_household(
            body=RecipeHouseholdsAddRequest(recipe_ids=[uuid.uuid4()], household_id=uuid.uuid4()),
            user=_user(), background_tasks=BackgroundTasks(),
            session=session,
        )

    assert exc_info.value.status_code == 403
    assert session.statements == []
    deps.publish.assert_not_awaited()


@pytest.mark.asyncio
async def test_add_rejects_inaccessible_recipes(deps) -> None:
    deps.accessible.side_effect = HTTPException(status_code=404, detail="Recipe not found")
    target, *_ = deps.members
    session = RecordingSession()

    with pytest.raises(HTTPException) as exc_info:
        await add_to_household.add_recipes_to_household(
            body=RecipeHouseholdsAddRequest(recipe_ids=[uuid.uuid4()], household_id=target),
            user=_user(), background_tasks=BackgroundTasks(),
            session=session,
        )

    assert exc_info.value.status_code == 404
    assert not session.committed


@pytest.mark.asyncio
async def test_add_deduplicates_recipe_ids(deps) -> None:
    target, *_ = deps.members
    recipe_id = uuid.uuid4()
    session = RecordingSession()

    await add_to_household.add_recipes_to_household(
        body=RecipeHouseholdsAddRequest(recipe_ids=[recipe_id, recipe_id], household_id=target),
        user=_user(), background_tasks=BackgroundTasks(),
        session=session,
    )

    deps.allergens.assert_awaited_once_with(session, [recipe_id])


@pytest.mark.asyncio
async def test_move_links_to_target_removes_from_source_and_notifies_both(deps) -> None:
    source, target, _ = deps.members
    recipe_ids = [uuid.uuid4()]
    session = RecordingSession()

    await move_to_household.move_recipes_to_household(
        body=RecipeHouseholdsMoveRequest(recipe_ids=recipe_ids, from_household_id=source, to_household_id=target),
        user=_user(), background_tasks=BackgroundTasks(),
        session=session,
    )

    insert_sql, delete_sql = session.sql()
    assert "ON CONFLICT (recipe_id, household_id) DO NOTHING" in insert_sql
    assert "DELETE FROM recipe_households" in delete_sql
    assert "recipe_households.household_id =" in delete_sql
    assert not any("meal_plan" in sql for sql in session.sql())
    assert session.committed
    assert _published_scopes(deps.publish) == {
        get_scope_key("recipes", uuid.uuid4(), source),
        get_scope_key("recipes", uuid.uuid4(), target),
    }


@pytest.mark.asyncio
async def test_move_retry_is_a_no_op_not_an_error(deps) -> None:
    source, target, _ = deps.members
    recipe_ids = [uuid.uuid4()]
    deps.linked.return_value = {recipe_ids[0]: [target]}
    body = RecipeHouseholdsMoveRequest(recipe_ids=recipe_ids, from_household_id=source, to_household_id=target)

    await move_to_household.move_recipes_to_household(body=body, user=_user(), background_tasks=BackgroundTasks(), session=RecordingSession())
    await move_to_household.move_recipes_to_household(body=body, user=_user(), background_tasks=BackgroundTasks(), session=RecordingSession())

    assert deps.allergens.await_count == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("non_member", ["from", "to"])
async def test_move_requires_membership_of_both_households(deps, non_member: str) -> None:
    member, *_ = deps.members
    outsider = uuid.uuid4()
    source, target = (outsider, member) if non_member == "from" else (member, outsider)
    session = RecordingSession()

    with pytest.raises(HTTPException) as exc_info:
        await move_to_household.move_recipes_to_household(
            body=RecipeHouseholdsMoveRequest(recipe_ids=[uuid.uuid4()], from_household_id=source, to_household_id=target),
            user=_user(), background_tasks=BackgroundTasks(),
            session=session,
        )

    assert exc_info.value.status_code == 403
    assert session.statements == []


@pytest.mark.asyncio
async def test_move_rejects_same_source_and_target(deps) -> None:
    household, *_ = deps.members

    with pytest.raises(HTTPException) as exc_info:
        await move_to_household.move_recipes_to_household(
            body=RecipeHouseholdsMoveRequest(
                recipe_ids=[uuid.uuid4()], from_household_id=household, to_household_id=household,
            ),
            user=_user(), background_tasks=BackgroundTasks(),
            session=RecordingSession(),
        )

    assert exc_info.value.status_code == 400


def test_bulk_requests_require_between_one_and_max_ids() -> None:
    household = uuid.uuid4()
    with pytest.raises(ValidationError):
        RecipeHouseholdsAddRequest(recipe_ids=[], household_id=household)
    with pytest.raises(ValidationError):
        RecipeHouseholdsAddRequest(
            recipe_ids=[uuid.uuid4() for _ in range(MAX_BULK_RECIPE_IDS + 1)], household_id=household,
        )


@pytest.mark.asyncio
async def test_accessible_recipes_passes_when_all_found() -> None:
    recipe_ids = [uuid.uuid4(), uuid.uuid4()]
    session = RecordingSession(accessible_ids=recipe_ids)

    await common._require_accessible_recipes(session, recipe_ids, uuid.uuid4(), {uuid.uuid4()})

    [sql] = session.sql()
    assert "recipes.author_id =" in sql
    assert "recipe_households.household_id IN" in sql


@pytest.mark.asyncio
async def test_accessible_recipes_404_when_any_missing() -> None:
    found, missing = uuid.uuid4(), uuid.uuid4()
    session = RecordingSession(accessible_ids=[found])

    with pytest.raises(HTTPException) as exc_info:
        await common._require_accessible_recipes(session, [found, missing], uuid.uuid4(), {uuid.uuid4()})

    assert exc_info.value.status_code == 404


def test_planned_days_counts_distinct_days_from_today_in_household() -> None:
    sql = _sql(planned_days._planned_days_statement(uuid.uuid4(), [uuid.uuid4()], date(2026, 7, 14)))

    assert "count(DISTINCT meal_plan_entries.date)" in sql
    assert "meal_plan_entries.date >=" in sql
    assert "meal_plan_entries.household_id =" in sql
    assert "meal_plan_entries.recipe_id IN" in sql
    assert "GROUP BY meal_plan_entries.recipe_id" in sql


@pytest.mark.asyncio
async def test_planned_days_route_returns_counts_keyed_by_recipe_id() -> None:
    first, second = uuid.uuid4(), uuid.uuid4()
    result = SimpleNamespace(all=lambda: [(first, 2), (second, 0)])
    session = SimpleNamespace(execute=AsyncMock(return_value=result))

    counts = await planned_days.recipe_planned_days(
        ids=f"{first},{second}",
        from_=date.today().isoformat(),
        user=SimpleNamespace(),
        session=session,
        household_id=uuid.uuid4(),
    )

    assert counts == {str(first): 2}


@pytest.mark.asyncio
async def test_planned_days_route_rejects_from_far_from_server_date() -> None:
    session = SimpleNamespace(execute=AsyncMock())

    with pytest.raises(HTTPException) as exc_info:
        await planned_days.recipe_planned_days(
            ids=str(uuid.uuid4()),
            from_=(date.today() + timedelta(days=5)).isoformat(),
            user=SimpleNamespace(),
            session=session,
            household_id=uuid.uuid4(),
        )

    assert exc_info.value.status_code == 400
    session.execute.assert_not_awaited()


@pytest.mark.parametrize("value", ["not-a-uuid", f"{uuid.uuid4()},nope"])
def test_parse_recipe_ids_rejects_invalid(value: str) -> None:
    with pytest.raises(HTTPException) as exc_info:
        planned_days._parse_recipe_ids(value)

    assert exc_info.value.status_code == 400


def test_parse_recipe_ids_rejects_too_many() -> None:
    value = ",".join(str(uuid.uuid4()) for _ in range(MAX_BULK_RECIPE_IDS + 1))

    with pytest.raises(HTTPException):
        planned_days._parse_recipe_ids(value)


def test_parse_recipe_ids_deduplicates_and_skips_blanks() -> None:
    recipe_id = uuid.uuid4()

    assert planned_days._parse_recipe_ids(f"{recipe_id}, ,{recipe_id}") == [recipe_id]


def test_new_routes_are_not_shadowed_by_recipe_id_routes() -> None:
    get_paths = [route.path for route in recipes.router.routes if "GET" in getattr(route, "methods", set())]
    post_paths = {route.path for route in recipes.router.routes if "POST" in getattr(route, "methods", set())}

    assert get_paths.index("/recipes/planned-days") < get_paths.index("/recipes/{recipe_id}")
    assert {"/recipes/households/add", "/recipes/households/move"} <= post_paths


def _push_tasks(background: BackgroundTasks):
    return [(task.func, task.kwargs) for task in background.tasks]


@pytest.mark.asyncio
async def test_add_notifies_target_only_for_recipes_new_to_it_and_excludes_actor(deps) -> None:
    target, other, _ = deps.members
    already_there, fresh = uuid.uuid4(), uuid.uuid4()
    deps.linked.return_value = {already_there: [target], fresh: [other]}
    user, background = _user(), BackgroundTasks()

    await add_to_household.add_recipes_to_household(
        body=RecipeHouseholdsAddRequest(recipe_ids=[already_there, fresh], household_id=target),
        background_tasks=background, user=user, session=RecordingSession(),
    )

    assert _push_tasks(background) == [(
        add_to_household.push_svc.notify_household_recipes_added_in_background,
        {"actor_id": user.id, "household_ids": [target], "recipe_ids": [fresh]},
    )]


@pytest.mark.asyncio
async def test_add_does_not_notify_when_every_recipe_is_already_in_target(deps) -> None:
    target, *_ = deps.members
    recipe_id = uuid.uuid4()
    deps.linked.return_value = {recipe_id: [target]}
    background = BackgroundTasks()

    await add_to_household.add_recipes_to_household(
        body=RecipeHouseholdsAddRequest(recipe_ids=[recipe_id], household_id=target),
        background_tasks=background, user=_user(), session=RecordingSession(),
    )

    assert background.tasks == []


@pytest.mark.asyncio
async def test_move_notifies_only_the_target_household(deps) -> None:
    source, target, _ = deps.members
    recipe_ids = [uuid.uuid4(), uuid.uuid4()]
    deps.linked.return_value = {recipe_ids[0]: [source], recipe_ids[1]: [source, target]}
    user, background = _user(), BackgroundTasks()

    await move_to_household.move_recipes_to_household(
        body=RecipeHouseholdsMoveRequest(recipe_ids=recipe_ids, from_household_id=source, to_household_id=target),
        background_tasks=background, user=user, session=RecordingSession(),
    )

    assert _push_tasks(background) == [(
        move_to_household.push_svc.notify_household_recipes_added_in_background,
        {"actor_id": user.id, "household_ids": [target], "recipe_ids": [recipe_ids[0]]},
    )]


@pytest.mark.asyncio
async def test_move_retry_does_not_notify_again(deps) -> None:
    source, target, _ = deps.members
    recipe_id = uuid.uuid4()
    deps.linked.return_value = {recipe_id: [target]}
    background = BackgroundTasks()

    await move_to_household.move_recipes_to_household(
        body=RecipeHouseholdsMoveRequest(recipe_ids=[recipe_id], from_household_id=source, to_household_id=target),
        background_tasks=background, user=_user(), session=RecordingSession(),
    )

    assert background.tasks == []
