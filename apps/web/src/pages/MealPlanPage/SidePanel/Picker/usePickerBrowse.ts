import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useCookCounts } from '@carrot/shared/hooks/useCookCounts'
import {
  activeFilterCount as countActiveFilters,
  defaultDirection,
  DEFAULT_SORT,
  EMPTY_FILTERS,
  flipDirection,
  isDefaultSort,
  sortRecipes,
  toggleFilterValue,
  type BrowseFilterState,
  type DishType,
  type SortDirection,
  type SortKey,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { foldForSearch } from '@carrot/shared/utils/searchFold'
import { useHousehold } from '../../../../context/useHousehold'
import { filterRecipes } from '../../../RecipesPage/helpers'

const matchesQuery = (recipe: RecipeOut, query: string): boolean =>
  foldForSearch(recipe.title).includes(query)

/**
 * Local (non-URL) browse state for the meal-plan picker, built on the same
 * taxonomy filter/sort helpers the Recipes page uses.
 */
export const usePickerBrowse = (recipes: RecipeOut[]) => {
  const { i18n } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<BrowseFilterState>(EMPTY_FILTERS)
  const [sort, setSortKey] = useState<SortKey>(DEFAULT_SORT)
  const [direction, setDirection] = useState<SortDirection>(
    defaultDirection(DEFAULT_SORT)
  )
  const { counts: cookCounts } = useCookCounts(
    activeHouseholdId ?? null,
    sort === 'mostCooked'
  )

  const toggleFilter = useCallback(
    (group: TaxonomyGroup, slug: string) =>
      setFilters((current) => toggleFilterValue(current, group, slug)),
    []
  )

  const selectDishType = useCallback(
    (dishType: DishType | null) =>
      setFilters((current) => ({
        ...current,
        dishType: current.dishType === dishType ? null : dishType,
      })),
    []
  )

  const setSort = useCallback(
    (next: SortKey) => {
      if (next === sort) setDirection((current) => flipDirection(current))
      else {
        setSortKey(next)
        setDirection(defaultDirection(next))
      }
    },
    [sort]
  )

  const clearAll = useCallback(() => setFilters(EMPTY_FILTERS), [])

  // Filtering and sorting the whole library runs at low priority so typing stays responsive.
  const deferredQuery = useDeferredValue(query)
  const visibleRecipes = useMemo(() => {
    const needle = foldForSearch(deferredQuery.trim())
    const filtered = filterRecipes(recipes, filters)
    const searched = needle
      ? filtered.filter((recipe) => matchesQuery(recipe, needle))
      : filtered

    return sortRecipes(searched, sort, direction, cookCounts, i18n.language)
  }, [
    recipes,
    filters,
    deferredQuery,
    sort,
    direction,
    cookCounts,
    i18n.language,
  ])

  const activeFilterCount = countActiveFilters(filters)

  return {
    query,
    setQuery,
    filters,
    sort,
    direction,
    setSort,
    toggleFilter,
    selectDishType,
    clearAll,
    activeFilterCount,
    badgeCount: activeFilterCount + (isDefaultSort(sort, direction) ? 0 : 1),
    visibleRecipes,
  }
}

export type PickerBrowse = ReturnType<typeof usePickerBrowse>
