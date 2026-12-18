import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import BackgroundTasks, HTTPException
from sqlalchemy.dialects import postgresql

from api.models import RecipeHouseholdsRequest
from api.routes.households import common as households_common
from api.rate_limit import limiter
from api.routes.households import demote_member, join, leave, remove_member
from api.routes.households import update as household_update
from api.routes.recipes import set_households


def _request(ip: str = "203.0.113.9"):
    return SimpleNamespace(client=SimpleNamespace(host=ip), headers={})


@pytest.fixture(autouse=True)
def _reset_limiter():
    limiter.reset()
    yield
    limiter.reset()


def _sql(statement) -> str:
    return str(statement.compile(dialect=postgresql.dialect()))


def _rows(*ids):
    return [(i,) for i in ids]


@pytest.fixture
def unlink_deps(monkeypatch):
    mine, other = uuid.uuid4(), uuid.uuid4()
    recipe_id = uuid.uuid4()
    recipe = SimpleNamespace(id=recipe_id, author_id=uuid.uuid4())
    session = AsyncMock()
    session.get.return_value = recipe
    session.execute.side_effect = [_rows(mine, other)] + [Mock() for _ in range(5)]
    monkeypatch.setattr(set_households, "_user_household_ids", AsyncMock(return_value={mine}))
    link = AsyncMock()
    orphans = AsyncMock()
    monkeypatch.setattr(set_households, "_link_recipe_to_household", link)
    monkeypatch.setattr(set_households, "delete_orphan_recipes", orphans)
    monkeypatch.setattr(set_households, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(set_households.broadcaster, "publish", AsyncMock())
    monkeypatch.setattr(set_households, "_get_household_ids_map", AsyncMock(return_value={}))
    monkeypatch.setattr(set_households, "_viewer_allergens", AsyncMock(return_value=frozenset()))
    monkeypatch.setattr(set_households, "_build_recipe_out", Mock())
    monkeypatch.setattr(set_households.ai_consent, "mask_recipe", AsyncMock())
    return SimpleNamespace(mine=mine, other=other, recipe=recipe, session=session, link=link)


@pytest.mark.asyncio
async def test_empty_set_only_unlinks_callers_own_households(unlink_deps) -> None:
    d = unlink_deps
    d.recipe.author_id = uuid.uuid4()
    await set_households.set_recipe_households(
        recipe_id=d.recipe.id,
        body=RecipeHouseholdsRequest(household_ids=[]),
        background_tasks=BackgroundTasks(),
        user=SimpleNamespace(id=uuid.uuid4()),
        session=d.session,
    )

    deletes = [_sql(c.args[0]) for c in d.session.execute.await_args_list if _sql(c.args[0]).startswith("DELETE")]
    [delete_sql] = deletes
    assert "household_id IN" in delete_sql
    delete_stmt = next(c.args[0] for c in d.session.execute.await_args_list if _sql(c.args[0]).startswith("DELETE"))
    params = delete_stmt.compile(dialect=postgresql.dialect()).params
    assert str(d.other) not in str(params)
    assert str(d.mine) in str(params)
    d.link.assert_not_awaited()


@pytest.mark.asyncio
async def test_no_change_issues_no_delete(unlink_deps) -> None:
    d = unlink_deps
    d.session.execute.side_effect = [_rows(d.other)] + [Mock() for _ in range(5)]
    d.recipe.author_id = None
    # Caller isn't in `other` and recipe is only linked there, not authored by caller: not accessible.
    with pytest.raises(HTTPException) as exc:
        await set_households.set_recipe_households(
            recipe_id=d.recipe.id,
            body=RecipeHouseholdsRequest(household_ids=[]),
            background_tasks=BackgroundTasks(),
            user=SimpleNamespace(id=uuid.uuid4()),
            session=d.session,
        )
    assert exc.value.status_code == 404


def _membership_session(*, remaining):
    session = AsyncMock()
    household = SimpleNamespace(id=uuid.uuid4(), invite_code="OLDCODE1", name="H")
    member = SimpleNamespace(role="member")
    session.get.side_effect = lambda model, key: {
        "Household": household,
        "HouseholdMember": member,
    }.get(model.__name__, SimpleNamespace(active_household_id=None))
    results = []
    authored = Mock()
    authored.scalars.return_value.unique.return_value.all.return_value = []
    results.append(authored)
    rem = Mock()
    rem.scalars.return_value.all.return_value = remaining
    results.append(rem)
    session.execute.side_effect = results
    session.scalar.return_value = None
    return session, household


@pytest.mark.asyncio
async def test_detach_rotates_invite_code_when_members_remain(monkeypatch) -> None:
    session, household = _membership_session(remaining=[SimpleNamespace(user_id=uuid.uuid4(), role="admin", joined_at=1)])
    monkeypatch.setattr(households_common.ai_consent, "user_consent", AsyncMock(return_value=None))
    monkeypatch.setattr(households_common, "delete_orphan_recipes", AsyncMock())
    monkeypatch.setattr(households_common, "ensure_allergen_checks", AsyncMock())
    monkeypatch.setattr(households_common, "generate_invite_code", AsyncMock(return_value="NEWCODE1"))

    await households_common._detach_member(session, household.id, uuid.uuid4())

    assert household.invite_code == "NEWCODE1"


def test_remove_and_leave_both_go_through_detach() -> None:
    # Both endpoints share _detach_and_notify -> _detach_member, which rotates the code.
    assert remove_member._detach_and_notify is households_common._detach_and_notify
    assert leave._detach_and_notify is households_common._detach_and_notify


@pytest.mark.asyncio
async def test_old_code_no_longer_joins_after_rotation() -> None:
    session = AsyncMock()
    session.scalar.return_value = None  # old code matches no household any more
    with pytest.raises(HTTPException) as exc:
        await join.join_household(
            body=join.JoinRequest(code="OLDCODE1"), request=_request(), user=SimpleNamespace(id=uuid.uuid4()), session=session
        )
    assert exc.value.status_code == 404


@pytest.mark.asyncio
async def test_join_is_rate_limited_per_ip_across_users() -> None:
    session = AsyncMock()
    session.scalar.return_value = None
    request = _request("198.51.100.7")
    statuses = []
    for _ in range(25):
        with pytest.raises(HTTPException) as exc:
            await join.join_household(
                body=join.JoinRequest(code="NOPE1234"), request=request,
                user=SimpleNamespace(id=uuid.uuid4()), session=session,
            )
        statuses.append(exc.value.status_code)
    assert statuses[:20] == [404] * 20 and statuses[20:] == [429] * 5


@pytest.mark.asyncio
async def test_admin_cannot_remove_another_admin(monkeypatch) -> None:
    monkeypatch.setattr(remove_member, "_require_admin", AsyncMock())
    session = AsyncMock()
    session.get.return_value = SimpleNamespace(role="admin")
    detach = AsyncMock()
    monkeypatch.setattr(remove_member, "_detach_and_notify", detach)
    with pytest.raises(HTTPException) as exc:
        await remove_member.remove_member(
            uuid.uuid4(), uuid.uuid4(), BackgroundTasks(), user=SimpleNamespace(id=uuid.uuid4()), session=session
        )
    assert exc.value.status_code == 403
    detach.assert_not_awaited()


@pytest.mark.asyncio
async def test_demote_only_self_and_never_last_admin(monkeypatch) -> None:
    monkeypatch.setattr(demote_member, "_require_admin", AsyncMock())
    me = SimpleNamespace(id=uuid.uuid4(), email="a@b.co", nickname=None)
    session = AsyncMock()
    with pytest.raises(HTTPException) as other:
        await demote_member.demote_member(uuid.uuid4(), uuid.uuid4(), user=me, session=session)
    assert other.value.status_code == 403

    session.scalar.return_value = 1
    with pytest.raises(HTTPException) as last:
        await demote_member.demote_member(uuid.uuid4(), me.id, user=me, session=session)
    assert last.value.status_code == 400

    member = SimpleNamespace(user_id=me.id, role="admin", joined_at=None)
    session.scalar.return_value = 2
    session.get.return_value = member
    from datetime import datetime
    member.joined_at = datetime(2024, 1, 1)
    out = await demote_member.demote_member(uuid.uuid4(), me.id, user=me, session=session)
    assert out.role == "member" and member.role == "member"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "body",
    [
        {"allergens": []},
        {"allergens": ["milk"]},
        {"name": "New"},
        {"color": households_common.PRESET_COLORS[0]},
    ],
)
async def test_member_cannot_update_household(monkeypatch, body) -> None:
    household = SimpleNamespace(name="Home", color="#fff", allergens=["eggs"])
    session = AsyncMock()
    session.execute.return_value = Mock(scalar_one_or_none=Mock(return_value=SimpleNamespace(role="member")))
    session.get.return_value = household
    ensure = AsyncMock()
    monkeypatch.setattr(household_update, "ensure_allergen_checks", ensure)
    with pytest.raises(HTTPException) as exc:
        await household_update.update_household(
            uuid.uuid4(),
            household_update.HouseholdUpdate(**body),
            user=SimpleNamespace(id=uuid.uuid4()),
            session=session,
        )
    assert exc.value.status_code == 403
    assert household.name == "Home"
    assert household.color == "#fff"
    assert household.allergens == ["eggs"]
    session.commit.assert_not_awaited()
    ensure.assert_not_awaited()


@pytest.mark.asyncio
async def test_admin_can_update_household_allergens(monkeypatch) -> None:
    household = SimpleNamespace(name="Home", color="#fff", allergens=["eggs"])
    session = AsyncMock()
    session.execute.return_value = Mock(scalar_one_or_none=Mock(return_value=SimpleNamespace(role="admin")))
    session.get.return_value = household
    monkeypatch.setattr(household_update, "_household_out", AsyncMock())
    monkeypatch.setattr(household_update, "ensure_allergen_checks", AsyncMock(return_value=0))
    monkeypatch.setattr(household_update, "household_audience_recipe_ids", AsyncMock(return_value=[]))
    await household_update.update_household(
        uuid.uuid4(),
        household_update.HouseholdUpdate(allergens=["milk"]),
        user=SimpleNamespace(id=uuid.uuid4()),
        session=session,
    )
    assert household.allergens == ["milk"]
    session.commit.assert_awaited_once()
