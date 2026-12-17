import { DISH_TYPES, PILL_GROUP_ORDER, SHEET_GROUP_ORDER } from './constants'
import { GROUP_SLUGS, timeBucketsFor } from './normalize'
import type { BrowseFilterState, DishType, RecipeTaxonomy, TaxonomyGroup, TaxonomyListGroup, TimeBucket } from './types'

export interface FilterableRecipe {
  id?: string
  taxonomy: RecipeTaxonomy
  total_time_minutes: number | null
  is_favourite: boolean
  thumbnail_url?: string | null
  created_at?: string
}

export type FacetCounts = Record<TaxonomyGroup, Record<string, number>>

export type ActiveFilter =
  | { kind: 'dishType'; slug: DishType }
  | { kind: 'time'; slug: TimeBucket }
  | { kind: 'favourite' }
  | { kind: 'chip'; group: TaxonomyListGroup; slug: string }

const LIST_GROUPS: readonly TaxonomyListGroup[] = ['meal', 'diet', 'protein', 'carb', 'cuisine', 'method']

const hasDishType = (recipe: FilterableRecipe, dishType: DishType): boolean =>
  recipe.taxonomy.dish_type === dishType || (dishType === 'breakfast' && recipe.taxonomy.meal.includes('breakfast'))

const hasTimeBucket = (recipe: FilterableRecipe, bucket: TimeBucket): boolean =>
  timeBucketsFor(recipe.total_time_minutes).includes(bucket)

const selectedSlugs = (state: BrowseFilterState, group: TaxonomyListGroup): ReadonlySet<string> => state[group]

const matchesGroup = (recipe: FilterableRecipe, state: BrowseFilterState, group: TaxonomyGroup): boolean => {
  if (group === 'dishType') return state.dishType === null || hasDishType(recipe, state.dishType)
  if (group === 'time') return state.time === null || hasTimeBucket(recipe, state.time)

  const selected = selectedSlugs(state, group)
  if (selected.size === 0) return true

  const values: readonly string[] = recipe.taxonomy[group]
  if (group === 'diet') {
    for (const slug of selected) if (!values.includes(slug)) return false
    return true
  }
  for (const slug of selected) if (values.includes(slug)) return true
  return false
}

const matchesAllExcept = (recipe: FilterableRecipe, state: BrowseFilterState, skip: TaxonomyGroup | null): boolean => {
  if (state.favourite && !recipe.is_favourite) return false
  return SHEET_GROUP_ORDER.every((group) => group === skip || matchesGroup(recipe, state, group))
}

export const matchesFilters = (recipe: FilterableRecipe, state: BrowseFilterState): boolean =>
  matchesAllExcept(recipe, state, null)

const addToGroupCounts = (
  counts: Record<string, number>,
  recipe: FilterableRecipe,
  state: BrowseFilterState,
  group: TaxonomyGroup
) => {
  if (group === 'dishType') {
    for (const slug of DISH_TYPES) if (hasDishType(recipe, slug)) counts[slug] = (counts[slug] ?? 0) + 1
    return
  }
  if (group === 'time') {
    for (const slug of timeBucketsFor(recipe.total_time_minutes)) counts[slug] = (counts[slug] ?? 0) + 1
    return
  }

  const values: readonly string[] = recipe.taxonomy[group]
  const hasSelection = state[group].size > 0
  const currentMatch = hasSelection && matchesGroup(recipe, state, group)
  for (const slug of GROUP_SLUGS[group]) {
    const has = values.includes(slug)
    const wouldMatch = group === 'diet' ? (!hasSelection || currentMatch) && has : currentMatch || has
    if (wouldMatch) counts[slug] = (counts[slug] ?? 0) + 1
  }
}

export const facetCounts = (recipes: readonly FilterableRecipe[], state: BrowseFilterState): FacetCounts => {
  const result = {} as FacetCounts
  for (const group of SHEET_GROUP_ORDER) {
    result[group] = Object.fromEntries(GROUP_SLUGS[group].map((slug) => [slug, 0]))
  }

  for (const recipe of recipes) {
    if (state.favourite && !recipe.is_favourite) continue

    let failed: TaxonomyGroup | null = null
    let failedCount = 0
    for (const group of SHEET_GROUP_ORDER) {
      if (matchesGroup(recipe, state, group)) continue

      failed = group
      failedCount++
      if (failedCount > 1) break
    }
    if (failedCount > 1) continue

    if (failed) addToGroupCounts(result[failed], recipe, state, failed)
    else for (const group of SHEET_GROUP_ORDER) addToGroupCounts(result[group], recipe, state, group)
  }

  return result
}

export interface AvailableGroups {
  groups: TaxonomyGroup[]
  dishTypes: DishType[]
  hasFavourites: boolean
}

export const availableGroups = (recipes: readonly FilterableRecipe[]): AvailableGroups => {
  const present = new Set<TaxonomyGroup>()
  const dishTypes = new Set<DishType>()
  let hasFavourites = false

  for (const recipe of recipes) {
    if (recipe.is_favourite) hasFavourites = true
    if (recipe.total_time_minutes != null) present.add('time')
    for (const slug of DISH_TYPES) if (hasDishType(recipe, slug)) dishTypes.add(slug)
    for (const group of LIST_GROUPS) if (recipe.taxonomy[group].length > 0) present.add(group)
  }
  if (dishTypes.size > 0) present.add('dishType')

  return {
    groups: SHEET_GROUP_ORDER.filter((group) => present.has(group)),
    dishTypes: DISH_TYPES.filter((slug) => dishTypes.has(slug)),
    hasFavourites,
  }
}

export const selectedSlugsFor = (state: BrowseFilterState, group: TaxonomyGroup): string[] => {
  if (group === 'dishType') return state.dishType ? [state.dishType] : []
  if (group === 'time') return state.time ? [state.time] : []
  return Array.from(state[group])
}

export const toggleFilterValue = <S extends BrowseFilterState>(state: S, group: TaxonomyGroup, slug: string): S => {
  if (group === 'dishType') return { ...state, dishType: state.dishType === slug ? null : (slug as DishType) }
  if (group === 'time') return { ...state, time: state.time === slug ? null : (slug as TimeBucket) }

  const next = new Set<string>(state[group])
  if (next.has(slug)) next.delete(slug)
  else next.add(slug)

  return { ...state, [group]: next }
}

export const clearFilterGroup = <S extends BrowseFilterState>(state: S, group: TaxonomyGroup): S => {
  if (group === 'dishType') return { ...state, dishType: null }
  if (group === 'time') return { ...state, time: null }

  return { ...state, [group]: new Set() }
}

export const activeFilterCount = (state: BrowseFilterState): number => {
  let count = LIST_GROUPS.reduce((sum, group) => sum + state[group].size, 0)
  if (state.dishType) count++
  if (state.time) count++
  if (state.favourite) count++
  return count
}

export const activeFilters = (state: BrowseFilterState): ActiveFilter[] => {
  const result: ActiveFilter[] = []
  if (state.dishType) result.push({ kind: 'dishType', slug: state.dishType })
  if (state.favourite) result.push({ kind: 'favourite' })
  if (state.time) result.push({ kind: 'time', slug: state.time })
  for (const group of PILL_GROUP_ORDER.filter((g) => g !== 'time') as TaxonomyListGroup[]) {
    for (const slug of state[group]) result.push({ kind: 'chip', group, slug })
  }
  return result
}

export const removeFilter = (state: BrowseFilterState, filter: ActiveFilter): BrowseFilterState => {
  if (filter.kind === 'dishType') return { ...state, dishType: null }
  if (filter.kind === 'time') return { ...state, time: null }
  if (filter.kind === 'favourite') return { ...state, favourite: false }

  const next = new Set<string>(state[filter.group])
  next.delete(filter.slug)
  return { ...state, [filter.group]: next }
}

export const mostRestrictiveFilter = (
  recipes: readonly FilterableRecipe[],
  state: BrowseFilterState
): ActiveFilter | null => {
  let best: ActiveFilter | null = null
  let bestCount = -1

  for (const filter of activeFilters(state)) {
    const next = removeFilter(state, filter)
    const count = recipes.reduce((sum, recipe) => sum + (matchesFilters(recipe, next) ? 1 : 0), 0)
    if (count > bestCount) {
      best = filter
      bestCount = count
    }
  }

  return best
}

export const tileRecipeFor = <T extends FilterableRecipe>(
  recipes: readonly T[],
  dishType: DishType,
  overrideRecipeId?: string | null
): T | null => {
  let newest: T | null = null

  for (const recipe of recipes) {
    if (!recipe.thumbnail_url) continue
    if (overrideRecipeId && recipe.id === overrideRecipeId) return recipe
    if (!hasDishType(recipe, dishType)) continue
    if (!newest || (recipe.created_at ?? '') > (newest.created_at ?? '')) newest = recipe
  }

  return newest
}

export const tileImageFor = (
  recipes: readonly FilterableRecipe[],
  dishType: DishType,
  overrideRecipeId?: string | null
): string | null => tileRecipeFor(recipes, dishType, overrideRecipeId)?.thumbnail_url ?? null
