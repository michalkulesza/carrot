import type { SFSymbol } from 'expo-symbols'
import type { Cuisine, Meal, Method, TaxonomyGroup } from '@carrot/shared/taxonomy'

const MEAL_SF_SYMBOLS: Record<Meal, SFSymbol> = {
  breakfast: 'cup.and.saucer',
  lunch: 'sun.max',
  dinner: 'moon',
  snack: 'popcorn',
}

const METHOD_SF_SYMBOLS: Record<Method, SFSymbol> = {
  baked: 'oven',
  grilled: 'flame',
  'one-pot': 'frying.pan',
  'air-fryer': 'fan',
  'slow-cooker': 'timer',
  'no-cook': 'leaf',
  'comfort-food': 'heart',
  'meal-prep': 'shippingbox',
}

export const TILE_SF_SYMBOLS: Partial<Record<TaxonomyGroup, Readonly<Record<string, SFSymbol>>>> = {
  meal: MEAL_SF_SYMBOLS,
  method: METHOD_SF_SYMBOLS,
}

export interface CuisineSection {
  titleKey: string
  slugs: readonly Cuisine[]
}

export const CUISINE_SECTIONS: readonly CuisineSection[] = [
  { titleKey: 'taxonomy.region.europe', slugs: ['italian', 'french', 'german', 'spanish', 'greek'] },
  { titleKey: 'taxonomy.region.asia', slugs: ['indian', 'chinese', 'japanese', 'thai', 'korean', 'vietnamese'] },
  { titleKey: 'taxonomy.region.middleEastAmericas', slugs: ['middle-eastern', 'mexican', 'american'] },
]
