from types import SimpleNamespace
from uuid import uuid4

import pytest

from api.services import taxonomy_migration
from api.services.taxonomy_migration import build_migration_updates, map_legacy_tag_names, run_taxonomy_migration


@pytest.mark.parametrize("names,field,expected", [
    (["Dessert"], "dish_type", "dessert"),
    (["Drink"], "dish_type", "drink"),
    (["Snack"], "dish_type", "snack"),
    (["Snack"], "meal", ["snack"]),
    (["Breakfast"], "meal", ["breakfast"]),
    (["Breakfast"], "dish_type", "breakfast"),
    (["Breakfast", "Dessert"], "dish_type", "dessert"),
    (["Lunch", "Dinner"], "meal", ["lunch", "dinner"]),
    (["Lunch"], "dish_type", None),
    (["Vegan", "Gluten-Free", "Dairy-Free", "Keto", "Low-Carb", "High-Protein", "Vegetarian"], "diet",
     ["vegetarian", "vegan", "gluten-free", "dairy-free", "low-carb", "keto", "high-protein"]),
    (["Baked", "Grilled", "One-Pot", "Comfort Food"], "method", ["baked", "grilled", "one-pot", "comfort-food"]),
    (["Chicken", "Beef", "Pork", "Fish", "Seafood", "Turkey", "Eggs"], "protein",
     ["chicken", "beef", "pork", "turkey", "fish", "seafood", "eggs"]),
    (["Tofu"], "protein", ["tofu-tempeh"]),
    (["Potatoes", "Rice", "Pasta", "Bread", "Noodles"], "carb", ["pasta", "noodles", "rice", "potatoes", "bread"]),
    (["Italian", "Mexican", "Indian", "French", "American"], "cuisine",
     ["italian", "french", "indian", "mexican", "american"]),
])
def test_default_tag_mapping(names, field, expected) -> None:
    assert getattr(map_legacy_tag_names(names), field) == expected


@pytest.mark.parametrize("name", ["Asian", "Mediterranean", "Quick", "Medium", "Long", "Spicy", "Party food", ""])
def test_dropped_and_unmapped_tags_map_to_nothing(name: str) -> None:
    assert map_legacy_tag_names([name]).model_dump() == map_legacy_tag_names([]).model_dump()


@pytest.mark.parametrize("name,field,expected", [
    ("Soup", "dish_type", "soup"),
    ("salad", "dish_type", "salad"),
    ("  Air Fryer ", "method", ["air-fryer"]),
    ("gluten free", "diet", ["gluten-free"]),
    ("Thai", "cuisine", ["thai"]),
    ("Beans-Lentils", "protein", ["beans-lentils"]),
])
def test_custom_tags_matching_a_slug_are_mapped(name, field, expected) -> None:
    assert getattr(map_legacy_tag_names([name]), field) == expected


def test_mapping_goes_through_normalize() -> None:
    result = map_legacy_tag_names(["Vegan", "Keto"])

    assert {"vegetarian", "dairy-free", "low-carb"} <= set(result.diet)


def test_updates_group_tag_names_per_recipe() -> None:
    first, second = uuid4(), uuid4()

    updates = build_migration_updates([(first, "Dessert"), (second, "Chicken"), (first, "Vegan")])

    by_id = {update["b_id"]: update for update in updates}
    assert by_id[first]["dish_type"] == "dessert"
    assert by_id[first]["diet"] == ["vegetarian", "vegan", "dairy-free"]
    assert by_id[second]["protein"] == ["chicken"]


class FakeConnection:
    def __init__(self, legacy_present: bool, rows: list[tuple], already_migrated: bool = False) -> None:
        self.legacy_present = legacy_present
        self.already_migrated = already_migrated
        self.rows = rows
        self.statements: list[str] = []
        self.update_params: list = []

    async def scalar(self, statement):
        sql = str(statement)
        if "legacy_recipe_tags" in sql:
            return self.already_migrated
        return self.legacy_present

    async def execute(self, statement, params=None):
        sql = str(statement)
        self.statements.append(sql)
        if sql.startswith("SELECT rt.recipe_id"):
            return SimpleNamespace(all=lambda: self.rows)
        if sql.startswith("UPDATE recipes"):
            self.update_params.append(params)
        if "RENAME TO legacy_recipe_tags" in sql or sql == "DROP TABLE recipe_tags":
            self.legacy_present = False
        return SimpleNamespace()


@pytest.mark.asyncio
async def test_migration_writes_taxonomy_and_renames_legacy_tables() -> None:
    recipe_id = uuid4()
    conn = FakeConnection(True, [(recipe_id, "Dessert"), (recipe_id, "Vegan")])

    assert await run_taxonomy_migration(conn) is True

    assert conn.update_params[0][0]["dish_type"] == "dessert"
    assert conn.statements[-2:] == [
        "ALTER TABLE recipe_tags RENAME TO legacy_recipe_tags",
        "ALTER TABLE tags RENAME TO legacy_tags",
    ]


@pytest.mark.asyncio
async def test_migration_is_idempotent() -> None:
    conn = FakeConnection(True, [(uuid4(), "Dessert")])
    await run_taxonomy_migration(conn)
    statements_after_first = len(conn.statements)

    assert await run_taxonomy_migration(conn) is False
    assert len(conn.statements) == statements_after_first


@pytest.mark.asyncio
async def test_migration_without_tagged_recipes_still_renames() -> None:
    conn = FakeConnection(True, [])

    assert await run_taxonomy_migration(conn) is True
    assert conn.update_params == []
    assert not conn.legacy_present


def test_column_ddl_is_idempotent() -> None:
    assert all("IF NOT EXISTS" in statement for statement in taxonomy_migration.TAXONOMY_COLUMN_DDL)
    assert len(taxonomy_migration.TAXONOMY_COLUMN_DDL) == 10


@pytest.mark.asyncio
async def test_recreated_legacy_tables_are_merged_and_dropped() -> None:
    recipe_id = uuid4()
    conn = FakeConnection(True, [(recipe_id, "Dessert")], already_migrated=True)

    assert await run_taxonomy_migration(conn) is True

    select_sql = next(sql for sql in conn.statements if sql.startswith("SELECT rt.recipe_id"))
    assert "taxonomy_version = 0" in select_sql and "taxonomy_user_edited = FALSE" in select_sql
    assert conn.update_params[0][0]["dish_type"] == "dessert"
    assert any(sql.startswith("INSERT INTO legacy_recipe_tags") for sql in conn.statements)
    assert conn.statements[-2:] == ["DROP TABLE recipe_tags", "DROP TABLE IF EXISTS tags"]
    assert not any("RENAME" in sql for sql in conn.statements)
