import type {
  CARBS,
  CUISINES,
  DIETS,
  DISH_TYPES,
  MEALS,
  METHODS,
  PROTEINS,
  SHEET_GROUP_ORDER,
  TIME_BUCKETS,
} from './constants'

export type DishType = (typeof DISH_TYPES)[number]
export type Meal = (typeof MEALS)[number]
export type TimeBucket = (typeof TIME_BUCKETS)[number]
export type Diet = (typeof DIETS)[number]
export type Protein = (typeof PROTEINS)[number]
export type Carb = (typeof CARBS)[number]
export type Cuisine = (typeof CUISINES)[number]
export type Method = (typeof METHODS)[number]

export type TaxonomyGroup = (typeof SHEET_GROUP_ORDER)[number]

export type TaxonomyListGroup = Exclude<TaxonomyGroup, 'dishType' | 'time'>

export interface RecipeTaxonomy {
  dish_type: DishType | null
  meal: Meal[]
  diet: Diet[]
  protein: Protein[]
  carb: Carb[]
  cuisine: Cuisine[]
  method: Method[]
}

export interface BrowseFilterState {
  dishType: DishType | null
  favourite: boolean
  time: TimeBucket | null
  diet: ReadonlySet<Diet>
  protein: ReadonlySet<Protein>
  carb: ReadonlySet<Carb>
  cuisine: ReadonlySet<Cuisine>
  method: ReadonlySet<Method>
  meal: ReadonlySet<Meal>
}

export const EMPTY_FILTERS: BrowseFilterState = {
  dishType: null,
  favourite: false,
  time: null,
  diet: new Set(),
  protein: new Set(),
  carb: new Set(),
  cuisine: new Set(),
  method: new Set(),
  meal: new Set(),
}

export const EMPTY_TAXONOMY: RecipeTaxonomy = {
  dish_type: null,
  meal: [],
  diet: [],
  protein: [],
  carb: [],
  cuisine: [],
  method: [],
}
