import json

from api.services import fdc_seed as seed_fdc
from api.services.ingredient_conversions import normalize_ingredient_name

FOOD_CSV = '"fdc_id","data_type","description","food_category_id","publication_date"\n"1","sr_legacy_food","Honey","19","2019-04-01"\n"2","sr_legacy_food","Rye flour, medium","20","2019-04-01"\n'
CATEGORY_CSV = '"id","code","description"\n"19","1900","Sweets"\n"20","2000","Cereal Grains and Pasta"\n'
UNIT_CSV = '"id","name"\n"1000","cup"\n"1001","tablespoon"\n'
PORTION_CSV = (
    '"id","fdc_id","seq_num","amount","measure_unit_id","portion_description","modifier","gram_weight","data_points","footnote","min_year_acquired"\n'
    '"10","1","1","1","1000","","","339","","",""\n'
    '"11","1","2","1","1001","","","21","","",""\n'
    '"12","2","1","1","9999","","cup, chopped","102","","",""\n'
    '"13","2","2","0.5","1000","","packed","51","","",""\n'
    '"14","999","1","1","1000","","","10","","",""\n'
)
SEED_PATH = seed_fdc.SEED_PATH
# USDA SR Legacy has no panko; its 50 g per cup is from King Arthur Baking's ingredient weight chart.
NO_FDC_ENTRIES = {"panko"}


def test_parse_foods_resolves_category():
    foods = seed_fdc.parse_foods(seed_fdc.read_csv_rows(FOOD_CSV), seed_fdc.read_csv_rows(CATEGORY_CSV))

    assert foods == [
        {"fdc_id": 1, "description": "Honey", "food_category": "Sweets"},
        {"fdc_id": 2, "description": "Rye flour, medium", "food_category": "Cereal Grains and Pasta"},
    ]


def test_parse_portions_builds_measures_and_skips_unknown_foods():
    portions = seed_fdc.parse_portions(
        seed_fdc.read_csv_rows(PORTION_CSV), seed_fdc.read_csv_rows(UNIT_CSV), {1, 2}
    )

    assert [(p["id"], p["measure"], p["gram_weight"], p["amount"]) for p in portions] == [
        (10, "1 cup", 339.0, 1.0),
        (11, "1 tablespoon", 21.0, 1.0),
        (12, "1 cup, chopped", 102.0, 1.0),
        (13, "0.5 cup packed", 51.0, 0.5),
    ]


def test_build_measure_handles_undetermined_unit_and_description():
    assert seed_fdc.build_measure("1", None, "cup, grated", "") == "1 cup, grated"
    assert seed_fdc.build_measure("2.0", "cup", "", "sifted") == "2 cup sifted"
    assert seed_fdc.build_measure("", None, "", "") == ""


def test_load_seed_rows_normalises_names_and_marks_sources():
    rows = seed_fdc.load_seed_rows(
        {
            "ingredients": [
                {
                    "name": "All-Purpose Flour",
                    "unit": "g",
                    "fdc_id": 1,
                    "fdc_portion_id": 10,
                    "grams_per_cup": 125,
                    "aliases": ["mąka pszenna", "all-purpose flour"],
                }
            ]
        }
    )

    assert [(r["normalized_name"], r["source"], r["verified"]) for r in rows] == [
        ("all purpose flour", "manual", True),
        ("mąka pszenna", "alias", True),
    ]


def test_seed_file_is_valid():
    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))["ingredients"]
    assert len(seed) >= 150

    seen: dict[str, str] = {}
    for entry in seed:
        assert entry["unit"] in {"ml", "g"}, entry["name"]
        if entry["name"] not in NO_FDC_ENTRIES:
            assert entry["fdc_id"] and entry["fdc_portion_id"], entry["name"]
        if entry["unit"] == "ml":
            assert entry["grams_per_cup"] is None, entry["name"]
        else:
            assert 10 <= entry["grams_per_cup"] <= 400, entry["name"]
        for name in [entry["name"], *entry["aliases"]]:
            normalized = normalize_ingredient_name(f"1 cup {name}")
            assert normalized, name
            assert seen.setdefault(normalized, entry["name"]) == entry["name"], (name, seen[normalized])

    names = {entry["name"] for entry in seed}
    assert {"all-purpose flour", "butter", "granulated sugar", "milk", "honey"} <= names


def test_seed_row_names_have_no_duplicates():
    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    rows = seed_fdc.load_seed_rows(seed)

    assert len({row["normalized_name"] for row in rows}) == len(rows)


def test_curated_flour_matches_us_abbreviations():
    rows = {row["normalized_name"]: row for row in seed_fdc.curated_seed_rows()}

    for line in ("1 cup AP flour", "1 cup a.p. flour", "1 cup A/P flour", "1 cup all purpose flour", "1 cup All-Purpose Flour"):
        name = normalize_ingredient_name(line)
        assert rows[name]["grams_per_cup"] == 125, line
    for line in ("1 cup EVOO", "1 cup confectioners’ sugar", "1 cup brown sugar, packed", "1 cup self rising flour"):
        assert normalize_ingredient_name(line) in rows, line


def test_curated_panko_rice_and_frying_oil_rows():
    rows = {row["normalized_name"]: row for row in seed_fdc.curated_seed_rows()}

    for line in ("1 cup panko", "1 cup panko breadcrumbs", "1 cup panko bread crumbs", "1 cup plain panko"):
        assert rows[normalize_ingredient_name(line)]["grams_per_cup"] == 50, line
    assert rows[normalize_ingredient_name("1 cup breadcrumbs")]["grams_per_cup"] == 108
    assert rows[normalize_ingredient_name("5 cup cooked short-grain rice")]["grams_per_cup"] == 186
    assert rows[normalize_ingredient_name("1 cup short-grain rice")]["grams_per_cup"] == 200
    oil = rows[normalize_ingredient_name("4 cup high-heat oil for frying (canola, safflower, or sunflower)")]
    assert oil["unit"] == "ml"
