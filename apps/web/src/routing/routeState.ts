import type { Location } from 'react-router-dom'
import {
  CARBS,
  CUISINES,
  DIETS,
  DISH_TYPES,
  GROUP_SLUGS,
  MEALS,
  METHODS,
  PROTEINS,
  TIME_BUCKETS,
  type BrowseFilterState,
} from '@carrot/shared/taxonomy'

export const RECIPES_PATH = '/recipes'

export type ImportMode = 'url' | 'text' | 'image'
export type StepLocation = { componentIndex: number; stepIndex: number }
export type RecipeFilters = BrowseFilterState & { q: string }

const FILTER_PARAMS = {
  dishType: 'dish',
  time: 'time',
  diet: 'diet',
  protein: 'protein',
  carb: 'carb',
  cuisine: 'cuisine',
  meal: 'meal',
  method: 'method',
} as const

const LIST_FILTER_GROUPS = [
  'diet',
  'protein',
  'carb',
  'cuisine',
  'meal',
  'method',
] as const

export const isRecipeId = (value: string | null): value is string =>
  Boolean(
    value &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  )

export const recipePath = (id: string, step?: StepLocation) => {
  const params = new URLSearchParams()
  if (step) params.set('step', `${step.componentIndex}-${step.stepIndex}`)
  const query = params.toString()

  return `/recipe/${encodeURIComponent(id)}${query ? `?${query}` : ''}`
}

export const parseStep = (value: string | null): StepLocation | null => {
  const match = value?.match(/^(0|[1-9]\d*)-(0|[1-9]\d*)$/)

  return match
    ? { componentIndex: Number(match[1]), stepIndex: Number(match[2]) }
    : null
}

export const parseImportMode = (value: string | null): ImportMode =>
  value === 'text' || value === 'image' ? value : 'url'

export type AddRecipeFocus = 'library'

export const parseAddRecipeFocus = (
  value: string | null
): AddRecipeFocus | null => (value === 'library' ? 'library' : null)

export const addRecipePath = (
  mode: ImportMode = 'url',
  focus?: AddRecipeFocus | null
) => {
  const params = new URLSearchParams()
  if (mode !== 'url') params.set('mode', mode)
  if (focus) params.set('focus', focus)
  const query = params.toString()

  return query ? `/recipe/new?${query}` : '/recipe/new'
}

const parseSlugs = <T extends string>(
  params: URLSearchParams,
  key: string,
  slugs: readonly T[]
): T[] => {
  const requested = new Set((params.get(key) ?? '').split(','))

  return slugs.filter((slug) => requested.has(slug))
}

export const parseRecipeFilters = (params: URLSearchParams): RecipeFilters => ({
  q: (params.get('q') ?? '').trim(),
  favourite: params.get('fav') === '1',
  dishType: parseSlugs(params, FILTER_PARAMS.dishType, DISH_TYPES)[0] ?? null,
  time: parseSlugs(params, FILTER_PARAMS.time, TIME_BUCKETS)[0] ?? null,
  diet: new Set(parseSlugs(params, FILTER_PARAMS.diet, DIETS)),
  protein: new Set(parseSlugs(params, FILTER_PARAMS.protein, PROTEINS)),
  carb: new Set(parseSlugs(params, FILTER_PARAMS.carb, CARBS)),
  cuisine: new Set(parseSlugs(params, FILTER_PARAMS.cuisine, CUISINES)),
  meal: new Set(parseSlugs(params, FILTER_PARAMS.meal, MEALS)),
  method: new Set(parseSlugs(params, FILTER_PARAMS.method, METHODS)),
})

export const recipeFiltersPath = (
  location: Location,
  filters: RecipeFilters
) => {
  const params = new URLSearchParams(location.search)
  const setOrDelete = (key: string, value: string) => {
    if (value) params.set(key, value)
    else params.delete(key)
  }

  setOrDelete('q', filters.q)
  setOrDelete('fav', filters.favourite ? '1' : '')
  setOrDelete(FILTER_PARAMS.dishType, filters.dishType ?? '')
  setOrDelete(FILTER_PARAMS.time, filters.time ?? '')
  for (const group of LIST_FILTER_GROUPS) {
    const selected: ReadonlySet<string> = filters[group]
    setOrDelete(
      FILTER_PARAMS[group],
      GROUP_SLUGS[group].filter((slug) => selected.has(slug)).join(',')
    )
  }
  params.delete('favorites')
  params.delete('tags')
  const query = params.toString()

  return `${RECIPES_PATH}${query ? `?${query}` : ''}${location.hash}`
}

// Search params the Recipes page owns; Home (`/`) used to be Recipes, so old links carry them.
const RECIPES_PAGE_PARAMS = [
  'q',
  'fav',
  'favorites',
  'tags',
  'dish',
  'time',
  'diet',
  'protein',
  'carb',
  'cuisine',
  'meal',
  'method',
  'sort',
  'dir',
  'view',
  'preview',
] as const

/** Where a legacy `/?q=…`-style URL should go (Recipes), or null when `/` should stay Home. */
export const legacyRecipesRedirect = (location: {
  pathname: string
  search: string
  hash: string
}): string | null => {
  if (location.pathname !== '/') return null
  const params = new URLSearchParams(location.search)
  if (!RECIPES_PAGE_PARAMS.some((key) => params.has(key))) return null

  return `${RECIPES_PATH}${location.search}${location.hash}`
}

export const parseMonth = (
  value: string | null,
  current: string
): string | null => {
  if (!value) return current
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null

  return value
}

export const settingsHashes = new Set([
  '#profile',
  '#stats',
  '#households',
  '#my-recipes',
  '#allergies',
  '#preferences',
  '#timers',
  '#data',
  '#account',
])

export const isSafeReturnPath = (value: string | null): value is string => {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return false
  try {
    const parsed = new URL(value, window.location.origin)

    return (
      parsed.origin === window.location.origin &&
      (parsed.pathname === '/' ||
        parsed.pathname === RECIPES_PATH ||
        parsed.pathname === '/plan' ||
        parsed.pathname === '/shopping' ||
        parsed.pathname === '/settings' ||
        parsed.pathname === '/recipe/new' ||
        /^\/recipe\/[0-9a-f-]+$/i.test(parsed.pathname) ||
        /^\/r\/[^/]+$/.test(parsed.pathname))
    )
  } catch {
    return false
  }
}
