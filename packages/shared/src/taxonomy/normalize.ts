import {
  CARBS,
  CUISINES,
  DIETS,
  DISH_TYPES,
  EXCLUSIVE_NONE_SLUG,
  MEALS,
  METHODS,
  PROTEINS,
  TIME_BUCKETS,
} from './constants'
import type { DishType, RecipeTaxonomy, TaxonomyGroup, TaxonomyListGroup, TimeBucket } from './types'

export const GROUP_SLUGS: Record<TaxonomyGroup, readonly string[]> = {
  dishType: DISH_TYPES,
  meal: MEALS,
  time: TIME_BUCKETS,
  diet: DIETS,
  protein: PROTEINS,
  carb: CARBS,
  cuisine: CUISINES,
  method: METHODS,
}

const orderedUnique = <T extends string>(values: readonly string[] | undefined, canonical: readonly T[]): T[] => {
  const present = new Set(values ?? [])
  return canonical.filter((slug) => present.has(slug))
}

const dropNoneIfMixed = <T extends string>(values: T[]): T[] =>
  values.length > 1 ? values.filter((slug) => slug !== EXCLUSIVE_NONE_SLUG) : values

type TaxonomyInput = {
  [K in keyof RecipeTaxonomy]?: RecipeTaxonomy[K] | readonly string[] | string | null
}

export const normalizeTaxonomy = (input: TaxonomyInput | null | undefined): RecipeTaxonomy => {
  const dishType = DISH_TYPES.find((slug) => slug === input?.dish_type) ?? null
  const list = (key: TaxonomyListGroup) => {
    const value = input?.[key]
    return Array.isArray(value) ? (value as string[]) : undefined
  }

  const diet = new Set<string>(list('diet'))
  if (diet.has('vegan')) {
    diet.add('vegetarian')
    diet.add('dairy-free')
  }
  if (diet.has('keto')) diet.add('low-carb')

  const meal = new Set<string>(list('meal'))
  if (dishType === 'breakfast') meal.add('breakfast')

  return {
    dish_type: dishType,
    meal: orderedUnique(Array.from(meal), MEALS),
    diet: orderedUnique(Array.from(diet), DIETS),
    protein: dropNoneIfMixed(orderedUnique(list('protein'), PROTEINS)),
    carb: dropNoneIfMixed(orderedUnique(list('carb'), CARBS)),
    cuisine: orderedUnique(list('cuisine'), CUISINES),
    method: orderedUnique(list('method'), METHODS),
  }
}

export const timeBucketsFor = (minutes: number | null | undefined): TimeBucket[] => {
  if (minutes == null) return []
  if (minutes <= 15) return ['lte15', 'lte30', 'lte60']
  if (minutes <= 30) return ['lte30', 'lte60']
  if (minutes <= 60) return ['lte60']
  return ['gt60']
}

export const toggleTaxonomySlug = (
  taxonomy: RecipeTaxonomy,
  group: Exclude<TaxonomyGroup, 'time'>,
  slug: string
): RecipeTaxonomy => {
  if (group === 'dishType') {
    return normalizeTaxonomy({ ...taxonomy, dish_type: taxonomy.dish_type === slug ? null : (slug as DishType) })
  }

  const current: string[] = taxonomy[group]
  if (current.includes(slug)) {
    return normalizeTaxonomy({ ...taxonomy, [group]: current.filter((value) => value !== slug) })
  }

  const isExclusiveGroup = group === 'protein' || group === 'carb'
  let next = [...current, slug]
  if (isExclusiveGroup) {
    next =
      slug === EXCLUSIVE_NONE_SLUG
        ? [EXCLUSIVE_NONE_SLUG]
        : next.filter((value) => value !== EXCLUSIVE_NONE_SLUG)
  }

  return normalizeTaxonomy({ ...taxonomy, [group]: next })
}

export const taxonomySlugsFor = (taxonomy: RecipeTaxonomy, group: Exclude<TaxonomyGroup, 'time'>): string[] =>
  group === 'dishType' ? (taxonomy.dish_type ? [taxonomy.dish_type] : []) : taxonomy[group]
