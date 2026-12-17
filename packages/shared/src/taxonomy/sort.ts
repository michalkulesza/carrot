import { getCollator } from '../utils/collator'

export const SORT_KEYS = ['recent', 'name', 'time', 'kcal', 'mostCooked'] as const

export type SortKey = (typeof SORT_KEYS)[number]
export type SortDirection = 'asc' | 'desc'

export const DEFAULT_SORT: SortKey = 'recent'

export interface SortableRecipe {
  id: string
  title: string
  created_at: string
  total_time_minutes: number | null
  kcal_per_serving: number | null
}

export type CookCountMap = Readonly<Record<string, number>>

export const defaultDirection = (sort: SortKey): SortDirection =>
  sort === 'recent' || sort === 'mostCooked' ? 'desc' : 'asc'

export const isDefaultSort = (sort: SortKey, direction: SortDirection): boolean =>
  sort === DEFAULT_SORT && direction === defaultDirection(DEFAULT_SORT)

export const flipDirection = (direction: SortDirection): SortDirection => (direction === 'asc' ? 'desc' : 'asc')

export const analyticsSortName = (sort: SortKey): string => (sort === 'mostCooked' ? 'most_cooked' : sort)

const createdAt = (recipe: SortableRecipe): number => new Date(recipe.created_at).getTime()

const compareNewestFirst = (a: SortableRecipe, b: SortableRecipe): number => createdAt(b) - createdAt(a)

const compareNullable = (a: number | null, b: number | null, direction: SortDirection): number => {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1

  return direction === 'asc' ? a - b : b - a
}

const comparePrimary = (
  sort: SortKey,
  direction: SortDirection,
  cookCounts: CookCountMap,
  language: string | undefined,
  a: SortableRecipe,
  b: SortableRecipe
): number => {
  const sign = direction === 'asc' ? 1 : -1

  switch (sort) {
    case 'recent':
      return sign * (createdAt(a) - createdAt(b))
    case 'name':
      return sign * getCollator(language).compare(a.title, b.title)
    case 'time':
      return compareNullable(a.total_time_minutes, b.total_time_minutes, direction)
    case 'kcal':
      return compareNullable(a.kcal_per_serving, b.kcal_per_serving, direction)
    case 'mostCooked':
      return sign * ((cookCounts[a.id] ?? 0) - (cookCounts[b.id] ?? 0))
  }
}

/** Missing time/kcal values always sort last; ties fall back to newest first. */
export const sortRecipes = <T extends SortableRecipe>(
  recipes: readonly T[],
  sort: SortKey,
  direction: SortDirection,
  cookCounts: CookCountMap = {},
  language?: string
): T[] =>
  recipes
    .slice()
    .sort((a, b) => comparePrimary(sort, direction, cookCounts, language, a, b) || compareNewestFirst(a, b))
