"""Cup lines seen in saved recipes that used to stay in cups: slash names, ranges and repeated amounts."""

from decimal import Decimal

import pytest

from api.services.allergen_keys import check_key
from api.services.ingredient_conversions import CupConversion, lookup_keys, normalize_ingredient_name
from api.services.stated_equivalents import extract_stated_equivalent
from api.services.unit_variant_backfill import _needs_backfill, _regenerate_component
from api.services.unit_variants import convert_ingredient_with_metadata
from api.services.variant_rebuild import convert_line, is_cup_line

CUP_ML = Decimal("236.6")


def grams(value):
    return CupConversion("g", Decimal(value))


ML = CupConversion("ml", None)
TABLE = {
    "plain flour": grams("125"), "all purpose flour": grams("125"), "beef stock": ML, "beef broth": ML,
    "chicken stock": ML, "chicken broth": ML, "heavy cream": ML, "lemon juice": ML, "sour cream": grams("230"),
    "powdered sugar": grams("120"), "cornflour": grams("128"), "almond": grams("140"), "almond milk": ML,
    "rice": grams("185"), "almond flour": grams("95"), "scallions": grams("100"),
    "parmesan cheese": grams("100"), "unsalted butter melted and cooled": grams("227"),
    "flaked sweetened coconut": grams("90"), "cream cheese": grams("240"), "coleslaw": grams("90"),
}


def conversions_for(line):
    """What `load_cup_conversions` answers for the line with TABLE as the conversion table."""
    name = normalize_ingredient_name(line)
    match = next((TABLE[key] for key in lookup_keys(name or "") if key in TABLE), None)
    return {name: match} if match is not None else {}


def metric(line):
    """The metric line as an import stores it: stated amounts first, then the table."""
    clean, equivalent = extract_stated_equivalent(line, CUP_ML)
    return convert_ingredient_with_metadata(clean, "metric", conversions_for(clean), CUP_ML, equivalent)


@pytest.mark.parametrize("line, expected", [
    ("1/3 cup plain flour / all-purpose flour", "42 g plain flour / all-purpose flour"),
    ("2 1/2 cup beef stock/broth, low sodium (yes, beef, not chicken! Note 3)",
     "590 ml beef stock/broth, low sodium (yes, beef, not chicken! Note 3)"),
    ("2 1/2 cup beef broth/stock, low sodium", "590 ml beef broth/stock, low sodium"),
    ("2 cup chicken stock / broth, low sodium", "475 ml chicken stock / broth, low sodium"),
    ("3/4 cup thickened/heavy cream, fridge cold", "175 ml thickened/heavy cream, fridge cold"),
    ("1/4 cup cornflour / cornstarch", "32 g cornflour / cornstarch"),
    ("1/4 cup icing sugar / powdered sugar", "30 g icing sugar / powdered sugar"),
    ("1/3 cup finely chopped green onions / scallions", "33 g finely chopped green onions / scallions"),
])
def test_either_side_of_a_slash_is_looked_up(line, expected):
    assert metric(line)[0] == expected


def test_a_shared_last_word_is_given_back_to_a_lone_side():
    assert lookup_keys("almond/coconut milk") == ["almond/coconut milk", "almond milk", "coconut milk"]
    assert "rice" not in lookup_keys("rice/almond flour")
    assert lookup_keys("beef stock/broth") == ["beef stock/broth", "beef stock", "beef broth", "broth"]


@pytest.mark.parametrize("line, expected", [
    ("2/3 cup / 150g Sour Cream", "150 g Sour Cream"),
    ("1/3 cup / 75g Full Fat Mayo", "75 g Full Fat Mayo"),
    ("1/2 cup / 50g crumbled Blue Cheese, or more to taste", "50 g crumbled Blue Cheese, or more to taste"),
    ("6 tbsp / 85g / 3oz Unsalted Butter", "85 g Unsalted Butter"),
    ("1/4 cup / 65 ml lemon juice", "65 ml lemon juice"),
    ("1/2 cup / 125ml Frank's Original Hot Sauce", "125 ml Frank's Original Hot Sauce"),
    ("1/2 cup / 125 ml dry white wine (or broth or water)", "125 ml dry white wine (or broth or water)"),
    ("3 cups (450 g) all-purpose flour (bread flour or Canadian flour works best)",
     "450 g all-purpose flour (bread flour or Canadian flour works best)"),
    ("2 cups (500 ml) beef or chicken broth/stock", "500 ml beef or chicken broth/stock"),
    ("1 cup (250ml) chicken bone broth or chicken stock", "250 ml chicken bone broth or chicken stock"),
    ("¼ cup (50g) packed brown sugar, or adjust to your preferred sweetness (notes 2 and 3)",
     "50 g packed brown sugar, or adjust to your preferred sweetness (notes 2 and 3)"),
    ("2 cups tomato puree or passata (480 g)", "480 g tomato puree or passata"),
    ("3-4 cups (360-480g) powdered sugar / icing sugar, to taste or as needed",
     "360-480 g powdered sugar / icing sugar, to taste or as needed"),
])
def test_an_amount_the_recipe_states_wins_over_the_table(line, expected):
    result, entry = metric(line)
    assert result == expected
    assert entry["source"] == "recipe"


@pytest.mark.parametrize("line, expected", [
    ("1 cup finely grated Parmesan cheese (3 ounces/85 grams)", "85 g finely grated Parmesan cheese"),
    ("½ cup unsalted butter melted and cooled (113g or 4oz)", "115 g unsalted butter melted and cooled"),
    ("1 cup flaked sweetened coconut (127g or 4 1/2oz)", "125 g flaked sweetened coconut"),
    ("1 cup (8 oz/227 g) cream cheese", "225 g cream cheese"),
    ("1 cup (227 g / 8 oz) cream cheese", "225 g cream cheese"),
])
def test_a_bracket_with_a_metric_and_a_non_metric_amount_is_read_as_the_metric_amount(line, expected):
    result, entry = metric(line)
    assert result == expected
    assert entry["source"] == "recipe"


@pytest.mark.parametrize("line", [
    "2 cups packed basil leaves (2 ½ ounces/75 grams, from 1 big bunch or 2 small bunches)",
    "3 large eggs (55-60g/2oz each)", "1 can (400g/16oz) black beans, drained",
    "1 large egg (55g / 2 oz in shell), at room temp",
    "50g / 1.5 oz dried rice sticks (or 120g/4oz fresh) (Note 3)",
    "1 cup cream cheese (8 oz/6 oz)", "1 cup cream cheese (100 g/85 g)",
])
def test_other_brackets_with_two_amounts_are_left_alone(line):
    assert extract_stated_equivalent(line, CUP_ML) == (line, None)


def test_a_bracket_of_a_single_non_metric_amount_is_unchanged():
    line = "4 cup (8 oz) coleslaw*"
    assert extract_stated_equivalent(line, CUP_ML) == (line, None)
    assert metric(line) == (line, None)


def test_a_repeated_non_metric_amount_is_dropped_and_the_table_is_used():
    line = "4 cups/32 ounces chicken broth"
    assert extract_stated_equivalent(line, CUP_ML) == (line, None)
    converted = convert_line(line, conversions_for(line), CUP_ML)
    assert converted.metric_line == "945 ml chicken broth"
    assert converted.imperial_line == line
    assert is_cup_line(line)


@pytest.mark.parametrize("line, expected, ends", [
    ("3-4 cup powdered sugar", "360-480 g powdered sugar", (3.0, 4.0, 360.0, 480.0)),
    ("3 to 4 cups powdered sugar", "360-480 g powdered sugar", (3.0, 4.0, 360.0, 480.0)),
    ("3 – 4 cups powdered sugar", "360-480 g powdered sugar", (3.0, 4.0, 360.0, 480.0)),
    ("1/2-3/4 cup heavy cream", "120-175 ml heavy cream", (0.5, 0.75, 120.0, 175.0)),
    ("½-¾ cup heavy cream", "120-175 ml heavy cream", (0.5, 0.75, 120.0, 175.0)),
    ("1 1/2-2 cups heavy cream", "355-475 ml heavy cream", (1.5, 2.0, 355.0, 475.0)),
])
def test_ranges_convert_both_ends(line, expected, ends):
    result, entry = metric(line)
    assert result == expected
    assert tuple(entry[key] for key in ("original_qty", "original_qty_max", "converted_qty", "converted_qty_max")) == ends


@pytest.mark.parametrize("line", ["1-1/2 cups powdered sugar", "4-3 cups powdered sugar", "1-2 oz powdered sugar"])
def test_quantities_that_are_not_a_rising_cup_range_stay_as_written(line):
    assert metric(line) == (line, None)


def test_a_single_amount_has_no_upper_ends():
    assert "original_qty_max" not in metric("1 cup powdered sugar")[1]


@pytest.mark.parametrize("line", [
    "200 g (1 cup) couscous", "300 g (3 cups) macaroni (elbow pasta) (Note 1)",
    "200 g Basmati rice (uncooked) — (approx. 7 oz / 1 cup)", "100 ml Light coconut milk — (approx. 3.4 fl oz / 2/5 cup)",
    "3.5 l / 3.75 quarts water (15 cups)", "2 eggs (100g)", "1 cup (250 ml) milk or 2 tbsp milk powder",
])
def test_lines_that_are_already_right_or_ambiguous_stay_as_they_are(line):
    assert extract_stated_equivalent(line, CUP_ML) == (line, None)
    assert metric(line) == (line, None)


def test_allergen_check_keys_are_unchanged():
    assert check_key("1/2 cup / 125ml Hot Sauce") == "/ 125ml hot sauce"
    assert check_key("4 cups/32 ounces chicken broth") == "cups/32 ounces chicken broth"


def test_backfill_converts_saved_lines_without_touching_the_recipe_text():
    ingredients = [
        "1/3 cup plain flour / all-purpose flour", "3 cups (450 g) all-purpose flour (bread flour or other works)",
        "200 g (1 cup) couscous",
    ]
    component = {
        "ingredients": ingredients, "steps": [], "metric_ingredients": ingredients, "imperial_ingredients": ingredients,
        "metric_ingredient_conversions": [None] * 3, "imperial_ingredient_conversions": [None] * 3,
    }
    conversions = {name: entry for line in ingredients for name, entry in conversions_for(line).items()}

    assert _needs_backfill(component, force=False)
    updated = _regenerate_component(component, conversions, CUP_ML)

    assert updated["ingredients"] == ingredients
    assert updated["metric_ingredients"] == [
        "42 g plain flour / all-purpose flour", "450 g all-purpose flour (bread flour or other works)",
        "200 g (1 cup) couscous",
    ]
    assert not _needs_backfill(updated, force=False)


def test_backfill_uses_the_amount_a_two_amount_bracket_states():
    line = "1 cup finely grated Parmesan cheese (3 ounces/85 grams)"
    entry = {"source": "table", "original_qty": 1.0, "converted_qty": 100.0}
    component = {
        "ingredients": [line], "steps": [], "metric_ingredients": ["100 g finely grated Parmesan cheese (3 ounces/85 grams)"],
        "imperial_ingredients": [line], "metric_ingredient_conversions": [entry], "imperial_ingredient_conversions": [None],
    }

    updated = _regenerate_component(component, conversions_for(line), CUP_ML)

    assert updated["metric_ingredients"] == ["85 g finely grated Parmesan cheese"]
    assert updated["metric_ingredient_conversions"][0]["source"] == "recipe"
