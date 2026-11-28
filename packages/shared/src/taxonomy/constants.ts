export const DISH_TYPES = [
  'breakfast',
  'main',
  'soup',
  'salad',
  'side',
  'dessert',
  'baking',
  'snack',
  'drink',
  'sauce',
] as const

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const

export const TIME_BUCKETS = ['lte15', 'lte30', 'lte60', 'gt60'] as const

export const DIETS = [
  'vegetarian',
  'vegan',
  'gluten-free',
  'dairy-free',
  'low-carb',
  'keto',
  'high-protein',
] as const

export const PROTEINS = [
  'chicken',
  'beef',
  'pork',
  'lamb',
  'turkey',
  'fish',
  'seafood',
  'eggs',
  'tofu-tempeh',
  'beans-lentils',
  'none',
] as const

export const CARBS = ['pasta', 'noodles', 'rice', 'potatoes', 'bread', 'grains', 'wraps', 'none'] as const

export const CUISINES = [
  'italian',
  'french',
  'german',
  'spanish',
  'greek',
  'middle-eastern',
  'indian',
  'chinese',
  'japanese',
  'thai',
  'korean',
  'vietnamese',
  'mexican',
  'american',
] as const

export const METHODS = [
  'baked',
  'grilled',
  'one-pot',
  'air-fryer',
  'slow-cooker',
  'no-cook',
  'comfort-food',
  'meal-prep',
] as const

export const DISH_TYPE_TILE_ORDER = DISH_TYPES

export const PILL_GROUP_ORDER = ['meal', 'time', 'diet', 'protein', 'carb', 'cuisine', 'method'] as const

export const SHEET_GROUP_ORDER = [
  'dishType',
  'meal',
  'time',
  'diet',
  'protein',
  'carb',
  'cuisine',
  'method',
] as const

export const DISH_TYPE_SF_SYMBOLS: Record<(typeof DISH_TYPES)[number], string> = {
  breakfast: 'cup.and.saucer',
  main: 'fork.knife',
  soup: 'takeoutbag.and.cup.and.straw',
  salad: 'leaf',
  side: 'carrot',
  dessert: 'birthday.cake',
  baking: 'oven',
  snack: 'popcorn',
  drink: 'wineglass',
  sauce: 'drop',
}

export const SINGLE_SELECT_GROUPS = ['dishType', 'time'] as const

export const EXCLUSIVE_NONE_SLUG = 'none'
