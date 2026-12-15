import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from sqlalchemy.dialects import postgresql

from api.models import ShoppingCategory
from api.main import app
from api.routes.shopping_list_buy_again import EventRow, rank_suggestions
from api.services.shopping_item_events import record_shopping_events
from api.shopping_item_names import display_name, name_key, strip_quantity

# No database fixture exists in the test infra, so these tests cover the pure functions,
# the SQL emitted by the event writer, and route registration order.


@pytest.mark.parametrize(
    ("text", "stripped"),
    [
        ("1 l milk", "milk"),
        ("Milk ", "Milk"),
        ("2½ tbsp fish sauce", "fish sauce"),
        ("2bananas", "2bananas"),
        ("500 g beef mince", "beef mince"),
        ("3 cloves garlic", "garlic"),
        ("1 large lemongrass stalk", "large lemongrass stalk"),
        ("1/2 cup flour", "flour"),
        ("2-3 limes", "limes"),
        ("1 1/2 tsp salt", "salt"),
        ("500g", "500g"),
        ("500 g", "500 g"),
        ("2x eggs", "eggs"),
        ("2 łyżki miodu", "miodu"),
        ("", ""),
    ],
)
def test_strip_quantity(text: str, stripped: str) -> None:
    assert strip_quantity(text) == stripped


def test_name_key_merges_case_spacing_and_quantity() -> None:
    assert name_key("1 l milk") == name_key("Milk ") == name_key("  MILK") == "milk"
    assert name_key("Oat   milk") == "oat milk"
    assert name_key("   ") == ""
    assert len(name_key("a" * 500)) == 200


def test_display_name_capitalises_first_letter_only() -> None:
    assert display_name("2 tbsp fish sauce") == "Fish sauce"
    assert display_name("oat MILK") == "Oat MILK"
    assert len(display_name("a" * 500)) == 200


class _FakeSession:
    def __init__(self) -> None:
        self.statements = []

    async def execute(self, statement):
        self.statements.append(statement)


def _item(text: str):
    return SimpleNamespace(id=uuid.uuid4(), text=text, category=ShoppingCategory.DAIRY_EGGS)


@pytest.mark.asyncio
async def test_record_events_is_idempotent_insert_and_skips_empty_names() -> None:
    session = _FakeSession()
    await record_shopping_events(
        session, household_id=uuid.uuid4(), user_id=uuid.uuid4(),
        items=[_item("1 l milk"), _item("   ")], kind="added",
    )

    assert len(session.statements) == 1
    sql = str(session.statements[0].compile(dialect=postgresql.dialect()))
    assert "ON CONFLICT (item_id, kind) DO NOTHING" in sql
    assert session.statements[0].compile().params["name_key_m0"] == "milk"
    assert "name_key_m1" not in session.statements[0].compile().params


@pytest.mark.asyncio
async def test_record_events_with_nothing_to_record_runs_no_query() -> None:
    session = _FakeSession()
    await record_shopping_events(
        session, household_id=uuid.uuid4(), user_id=uuid.uuid4(), items=[_item(" ")], kind="bought"
    )
    assert session.statements == []


NOW = datetime(2026, 12, 1, tzinfo=timezone.utc)


def _event(key: str, kind: str, days_ago: int, name: str | None = None, category: str = "other") -> EventRow:
    return EventRow(key, name or key.title(), category, kind, NOW - timedelta(days=days_ago))


def test_ranking_scores_bought_double_and_requires_two_events() -> None:
    events = [
        _event("milk", "added", 10), _event("milk", "bought", 9),  # score 3
        _event("eggs", "added", 8), _event("eggs", "added", 7),  # score 2
        _event("saffron", "bought", 1),  # one event: dropped
    ]
    result = rank_suggestions(events, set(), 24)
    assert [(s.name, s.count) for s in result] == [("Milk", 2), ("Eggs", 2)]


def test_ranking_breaks_ties_by_recency_and_uses_latest_name_and_category() -> None:
    events = [
        _event("rice", "added", 20, name="Rice", category="pantry"),
        _event("rice", "added", 15, name="Basmati Rice", category="frozen"),
        _event("beans", "added", 5), _event("beans", "added", 4),
    ]
    result = rank_suggestions(events, set(), 24)
    assert [s.name for s in result] == ["Beans", "Basmati Rice"]
    assert result[1].category is ShoppingCategory.FROZEN


def test_ranking_excludes_keys_still_on_the_list_and_applies_limit() -> None:
    events = [_event(k, "added", i) for k in ("a", "b", "c") for i in (1, 2)]
    assert {s.name for s in rank_suggestions(events, {"b"}, 24)} == {"A", "C"}
    assert len(rank_suggestions(events, set(), 2)) == 2


def test_buy_again_route_is_registered_before_item_id_routes() -> None:
    paths = [getattr(route, "path", "") for route in app.routes]
    buy_again = paths.index("/api/shopping-list/buy-again")
    assert all(buy_again < i for i, p in enumerate(paths) if p == "/api/shopping-list/{item_id}")
