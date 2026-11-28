from __future__ import annotations

from typing import Literal, get_args

from pydantic import BaseModel, Field, field_validator, model_validator

DISH_TYPES = ("breakfast", "main", "soup", "salad", "side", "dessert", "baking", "snack", "drink", "sauce")
MEALS = ("breakfast", "lunch", "dinner", "snack")
TIME_BUCKETS = ("lte15", "lte30", "lte60", "gt60")
DIETS = ("vegetarian", "vegan", "gluten-free", "dairy-free", "low-carb", "keto", "high-protein")
PROTEINS = (
    "chicken", "beef", "pork", "lamb", "turkey", "fish", "seafood", "eggs", "tofu-tempeh", "beans-lentils", "none",
)
CARBS = ("pasta", "noodles", "rice", "potatoes", "bread", "grains", "wraps", "none")
CUISINES = (
    "italian", "french", "german", "spanish", "greek", "middle-eastern", "indian", "chinese", "japanese", "thai",
    "korean", "vietnamese", "mexican", "american",
)
METHODS = ("baked", "grilled", "one-pot", "air-fryer", "slow-cooker", "no-cook", "comfort-food", "meal-prep")

DishType = Literal["breakfast", "main", "soup", "salad", "side", "dessert", "baking", "snack", "drink", "sauce"]
Meal = Literal["breakfast", "lunch", "dinner", "snack"]
TimeBucket = Literal["lte15", "lte30", "lte60", "gt60"]
Diet = Literal["vegetarian", "vegan", "gluten-free", "dairy-free", "low-carb", "keto", "high-protein"]
Protein = Literal[
    "chicken", "beef", "pork", "lamb", "turkey", "fish", "seafood", "eggs", "tofu-tempeh", "beans-lentils", "none"
]
Carb = Literal["pasta", "noodles", "rice", "potatoes", "bread", "grains", "wraps", "none"]
Cuisine = Literal[
    "italian", "french", "german", "spanish", "greek", "middle-eastern", "indian", "chinese", "japanese", "thai",
    "korean", "vietnamese", "mexican", "american",
]
Method = Literal["baked", "grilled", "one-pot", "air-fryer", "slow-cooker", "no-cook", "comfort-food", "meal-prep"]
# Gemini picks the closest listed cuisine unless it has an explicit escape value; "other" is dropped on parse.
LLMCuisine = Literal[get_args(Cuisine) + ("other",)]

LIST_GROUPS = ("meal", "diet", "protein", "carb", "cuisine", "method")
GROUP_SLUGS: dict[str, tuple[str, ...]] = {
    "dish_type": DISH_TYPES,
    "meal": MEALS,
    "diet": DIETS,
    "protein": PROTEINS,
    "carb": CARBS,
    "cuisine": CUISINES,
    "method": METHODS,
}



def _canonical(slugs: list[str], order: tuple[str, ...]) -> list[str]:
    unique = set(slugs)
    return [slug for slug in order if slug in unique]


class RecipeTaxonomy(BaseModel):
    dish_type: DishType | None = None
    meal: list[Meal] = Field(default_factory=list)
    diet: list[Diet] = Field(default_factory=list)
    protein: list[Protein] = Field(default_factory=list)
    carb: list[Carb] = Field(default_factory=list)
    cuisine: list[Cuisine] = Field(default_factory=list)
    method: list[Method] = Field(default_factory=list)

    @field_validator(*LIST_GROUPS, mode="after")
    @classmethod
    def _dedupe_and_order(cls, value: list[str], info) -> list[str]:
        return _canonical(value, GROUP_SLUGS[info.field_name])


def normalize_taxonomy(taxonomy: RecipeTaxonomy) -> RecipeTaxonomy:
    diet = set(taxonomy.diet)
    if "vegan" in diet:
        diet |= {"vegetarian", "dairy-free"}
    if "keto" in diet:
        diet.add("low-carb")

    meal = set(taxonomy.meal)
    if taxonomy.dish_type == "breakfast":
        meal.add("breakfast")

    protein = set(taxonomy.protein)
    if "none" in protein and len(protein) > 1:
        protein.discard("none")

    carb = set(taxonomy.carb)
    if "none" in carb and len(carb) > 1:
        carb.discard("none")

    return RecipeTaxonomy(
        dish_type=taxonomy.dish_type,
        meal=list(meal),
        diet=list(diet),
        protein=list(protein),
        carb=list(carb),
        cuisine=taxonomy.cuisine,
        method=taxonomy.method,
    )


def time_bucket(minutes: int | None) -> TimeBucket | None:
    if minutes is None:
        return None
    if minutes <= 15:
        return "lte15"
    if minutes <= 30:
        return "lte30"
    if minutes <= 60:
        return "lte60"
    return "gt60"


def lenient_taxonomy(raw: dict | None) -> RecipeTaxonomy:
    raw = raw or {}
    dish_type = raw.get("dish_type")
    values: dict[str, object] = {"dish_type": dish_type if dish_type in DISH_TYPES else None}
    for group in LIST_GROUPS:
        items = raw.get(group) or []
        values[group] = [item for item in items if isinstance(item, str) and item in GROUP_SLUGS[group]]
    return RecipeTaxonomy(**values)


DietConfidence = Literal["high", "medium", "low"]
CONFIDENT_ONLY_DIETS = ("gluten-free", "dairy-free")


class DietItem(BaseModel):
    slug: Diet
    confidence: DietConfidence


class LLMTaxonomy(BaseModel):
    dish_type: DishType | None = None
    meal: list[Meal] = Field(default_factory=list)
    diet: list[DietItem] = Field(default_factory=list)
    protein: list[Protein] = Field(default_factory=list)
    carb: list[Carb] = Field(default_factory=list)
    cuisine: list[LLMCuisine] = Field(default_factory=list)
    method: list[Method] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _drop_unknown_slugs(cls, data: object) -> object:
        if not isinstance(data, dict):
            return data
        cleaned = dict(data)
        if cleaned.get("dish_type") not in DISH_TYPES:
            cleaned["dish_type"] = None
        for group in LIST_GROUPS:
            items = cleaned.get(group) or []
            if group == "diet":
                cleaned[group] = [
                    item for item in items
                    if isinstance(item, dict) and item.get("slug") in DIETS and item.get("confidence") in ("high", "medium", "low")
                ]
            else:
                cleaned[group] = [item for item in items if item in GROUP_SLUGS[group]]
        return cleaned

    def to_taxonomy(self) -> RecipeTaxonomy:
        diet = [
            item.slug for item in self.diet
            if item.confidence == "high"
            or (item.confidence == "medium" and item.slug not in CONFIDENT_ONLY_DIETS)
        ]
        return normalize_taxonomy(RecipeTaxonomy(
            dish_type=self.dish_type,
            meal=self.meal,
            diet=diet,
            protein=self.protein,
            carb=self.carb,
            cuisine=self.cuisine,
            method=self.method,
        ))
