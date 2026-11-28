from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass

from api.taxonomy import RecipeTaxonomy, normalize_taxonomy


def _fold(text: str) -> str:
    lowered = text.lower().replace("ł", "l")
    decomposed = unicodedata.normalize("NFKD", lowered)
    return "".join(char for char in decomposed if not unicodedata.combining(char))


def _words(*stems: str) -> re.Pattern[str]:
    body = "|".join(stems)
    return re.compile(rf"\b(?:{body})\b")


@dataclass(frozen=True)
class Rule:
    pattern: re.Pattern[str]
    exempt: re.Pattern[str] | None = None


GLUTEN_FREE_MARKER = _words(
    r"gluten[- ]?free", r"gluten[- ]?frei", r"bez glutenu", r"sans gluten", r"sin gluten", r"senza glutine",
    r"sem gluten", r"tamari", r"glutenfrei",
)
DAIRY_FREE_MARKER = _words(
    r"dairy[- ]?free", r"vegan", r"vegane", r"vegano", r"wegansk\w*", r"bez nabialu", r"milchfrei", r"sans lait",
    r"sin lacteos", r"senza latticini", r"sem laticinios", r"plant[- ]?based", r"roslinn\w*",
)

GLUTEN_FLOUR_EXEMPT = _words(
    r"rice", r"almond", r"coconut", r"corn", r"buckwheat", r"chickpea", r"tapioca", r"potato", r"lentil", r"oat",
    r"ryz\w*", r"migdal\w*", r"kokos\w*", r"kukurydz\w*", r"gryczan\w*", r"reis\w*", r"mais", r"riz", r"arroz",
    r"amande", r"almendra", r"coco", r"mandorl\w*", r"cocco", r"ciecierzyc\w*", r"ziemniacz\w*",
)
GLUTEN_NOODLE_EXEMPT = _words(
    r"rice", r"glass", r"cellophane", r"mung", r"konjac", r"shirataki", r"buckwheat", r"chickpea", r"lentil", r"corn",
    r"ryz\w*", r"szklan\w*", r"gryczan\w*", r"reis\w*", r"riz", r"arroz", r"riso",
)
GLUTEN_TORTILLA_EXEMPT = _words(r"corn", r"kukurydz\w*", r"mais", r"maiz", r"mais")

GLUTEN_RULES = (
    Rule(_words(r"wheat", r"pszen\w*", r"weizen\w*", r"ble", r"trigo", r"frumento", r"grano")),
    Rule(
        _words(r"flour", r"mak[aiey]", r"mehl", r"farine", r"harina", r"farina", r"farinha", r"maczk\w*"),
        GLUTEN_FLOUR_EXEMPT,
    ),
    Rule(
        _words(
            r"bread", r"chleb\w*", r"bulk[aie]\w*", r"brot", r"pain", r"pane", r"pao", r"baguette", r"toast",
            r"croutons?", r"crouton\w*", r"flatbread", r"pita", r"naan", r"brioche", r"buns?", r"bagels?",
            r"breadcrumbs?", r"panko", r"paniermehl", r"chapelure", r"pangrattato", r"bulk\w* tart\w*",
            r"pan rallado", r"farinha de rosca",
        ),
        GLUTEN_FLOUR_EXEMPT,
    ),
    Rule(
        _words(
            r"pasta", r"spaghetti", r"penne", r"fusilli", r"linguine", r"fettuccine", r"tagliatelle", r"lasagn\w*",
            r"macaroni", r"rigatoni", r"farfalle", r"ravioli", r"tortellini", r"makaron\w*", r"nudeln?", r"noodles?",
            r"udon", r"ramen", r"soba", r"orzo", r"gnocchi", r"vermicelli", r"nouilles?", r"fideos", r"tallarines",
            r"macarrao", r"massa", r"kluski", r"pierogi",
        ),
        GLUTEN_NOODLE_EXEMPT,
    ),
    Rule(_words(r"couscous", r"cous cous", r"bulgur", r"semolina", r"semola", r"gries", r"kasz[aey] manna", r"kasz[aey] kuskus", r"kuskus")),
    Rule(_words(r"barley", r"jeczmien\w*", r"gerste", r"orge", r"cebada", r"orzo perlato", r"kasz[aey] jeczmienn\w*", r"cevada")),
    Rule(_words(r"rye", r"zyto", r"zytni\w*", r"roggen", r"seigle", r"centeno", r"segale", r"centeio")),
    Rule(_words(r"spelt", r"orkisz\w*", r"dinkel", r"epeautre", r"espelta", r"farro", r"spelta")),
    Rule(_words(r"seitan")),
    Rule(_words(r"beer", r"piwo", r"piwa", r"bier", r"biere", r"cerveza", r"birra", r"cerveja")),
    Rule(_words(r"malt", r"slod\w*", r"malz")),
    Rule(_words(
        r"soy sauce", r"soya sauce", r"sos sojowy", r"sosu sojowego", r"sojasauce", r"sojasosse", r"sauce soja",
        r"salsa de soja", r"salsa di soia", r"molho de soja", r"shoyu", r"teriyaki", r"hoisin", r"oyster sauce",
        r"worcestershire", r"sos ostrygowy", r"salsa worcester\w*",
    )),
    Rule(_words(r"tortillas?", r"tortilla\w*"), GLUTEN_TORTILLA_EXEMPT),
    Rule(_words(
        r"pastry", r"puff pastry", r"phyllo", r"filo", r"ciasto", r"ciasta", r"blatterteig", r"pate feuilletee",
        r"hojaldre", r"sfoglia", r"massa folhada", r"pizza dough", r"teig", r"pate brisee", r"pasta frolla",
    )),
    Rule(_words(r"wraps?", r"crackers?", r"cakes?", r"biscuits?", r"cookies?", r"wafers?", r"ciastk\w*", r"herbatnik\w*")),
)

PLANT_MILK_EXEMPT = _words(
    r"oat", r"almond", r"soy", r"soya", r"coconut", r"rice", r"cashew", r"hemp", r"plant", r"nut",
    r"owsian\w*", r"migdal\w*", r"sojow\w*", r"kokos\w*", r"ryzow\w*", r"hafer\w*", r"mandel\w*", r"soja", r"avoine",
    r"amande", r"avena", r"almendra", r"coco", r"riz", r"arroz", r"cocco", r"aveia", r"amendoa",
)
NUT_BUTTER_EXEMPT = _words(
    r"peanut", r"almond", r"nut", r"cocoa", r"cacao", r"shea", r"apple", r"sunflower", r"cashew", r"orzech\w*",
    r"fistashk\w*", r"arachid\w*", r"erdnuss\w*", r"nuss\w*", r"cacahuete", r"cacahuate", r"amendoim", r"kakao\w*",
    r"fistach\w*", r"slonecznik\w*", r"plant", r"sezam\w*", r"tahini", r"amande", r"almendra", r"coco", r"kokos\w*",
)
CREAM_EXEMPT = _words(
    r"coconut", r"oat", r"soy", r"soya", r"almond", r"cashew", r"plant", r"tartar", r"kokos\w*", r"owsian\w*", r"coco",
    r"cocco", r"sojow\w*", r"soja", r"avoine", r"avena", r"cacao", r"cocoa",
)

DAIRY_RULES = (
    Rule(_words(r"milk", r"mlek\w*", r"milch", r"lait", r"leche", r"latte", r"leite", r"mleczn\w*", r"nabial\w*"), PLANT_MILK_EXEMPT),
    Rule(
        _words(r"butter", r"masl\w*", r"beurre", r"mantequilla", r"burro", r"manteiga", r"manteca"),
        NUT_BUTTER_EXEMPT,
    ),
    Rule(_words(r"buttermilk", r"maslank\w*", r"kefir", r"kefir\w*", r"quark", r"skyr", r"ghee", r"whey", r"serwatk\w*", r"casein", r"kazein\w*")),
    Rule(
        _words(
            r"cream", r"smietan\w*", r"sahne", r"creme", r"crema", r"panna", r"nata", r"creme fraiche", r"schmand",
            r"creme fraiche", r"mascarpone",
        ),
        CREAM_EXEMPT,
    ),
    Rule(_words(
        r"cheese", r"ser", r"sera", r"serem", r"serek", r"serku", r"sery", r"twarog\w*", r"kase", r"fromage", r"queso",
        r"formaggio", r"queijo", r"parmesan\w*", r"parmigiano\w*", r"grana padano", r"mozzarella", r"cheddar", r"feta",
        r"ricotta", r"halloumi", r"paneer", r"gouda", r"gruyere", r"pecorino", r"brie", r"camembert", r"gorgonzola",
        r"emmental\w*", r"edam\w*", r"provolone", r"manchego", r"burrata", r"cottage", r"roquefort", r"stilton",
        r"oscypek", r"bryndz\w*", r"parmezan\w*",
    ), _words(r"vegan", r"vegane", r"vegano", r"wegansk\w*", r"dairy[- ]?free", r"plant", r"cashew")),
    Rule(_words(r"yogurt\w*", r"yoghurt\w*", r"jogurt\w*", r"joghurt\w*", r"yaourt\w*", r"yogur\w*", r"iogurte"), PLANT_MILK_EXEMPT),
    Rule(_words(r"custard", r"ice cream", r"lody", r"eis", r"gelato", r"glace", r"helado", r"sorvete", r"kremowk\w*")),
    Rule(_words(r"pesto"), DAIRY_FREE_MARKER),
)


def _contains(ingredients: Iterable[str], rules: tuple[Rule, ...], marker: re.Pattern[str]) -> bool:
    for ingredient in ingredients:
        text = _fold(ingredient)
        if marker.search(text):
            continue
        for rule in rules:
            if rule.pattern.search(text) and not (rule.exempt and rule.exempt.search(text)):
                return True
    return False


def contains_gluten(ingredients: Iterable[str]) -> bool:
    return _contains(ingredients, GLUTEN_RULES, GLUTEN_FREE_MARKER)


def contains_dairy(ingredients: Iterable[str]) -> bool:
    return _contains(ingredients, DAIRY_RULES, DAIRY_FREE_MARKER)


def guard_auto_taxonomy(taxonomy: RecipeTaxonomy, ingredients: list[str]) -> RecipeTaxonomy:
    cleaned = [ingredient for ingredient in ingredients if ingredient and ingredient.strip()]
    blocked: set[str] = set()
    if not cleaned or contains_gluten(cleaned):
        blocked.add("gluten-free")
    if not cleaned or contains_dairy(cleaned):
        blocked |= {"dairy-free", "vegan"}

    if not blocked & set(taxonomy.diet):
        return taxonomy

    diet = [slug for slug in taxonomy.diet if slug not in blocked]
    return normalize_taxonomy(taxonomy.model_copy(update={"diet": diet}))
