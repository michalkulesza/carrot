import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import * as Sentry from '@sentry/react'
import { getErrorStatus } from '@carrot/shared/api/errors'
import type { RecipeOut } from '@carrot/shared/types'
import { useCookCounts } from '@carrot/shared/hooks/useCookCounts'
import {
  analytics,
  toAnalyticsFilterGroup,
  trackGroupValueChange,
} from '@carrot/shared/analytics'
import {
  activeFilterCount as countActiveFilters,
  analyticsSortName,
  defaultDirection,
  DEFAULT_SORT,
  EMPTY_FILTERS,
  flipDirection,
  isDefaultSort,
  selectedSlugsFor,
  SORT_KEYS,
  sortRecipes,
  toggleFilterValue,
  type SortDirection,
  type SortKey,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { useHousehold } from '../../context/HouseholdContext'
import {
  parseRecipeFilters,
  recipeFiltersPath,
  type RecipeFilters,
} from '../../routing/routeState'
import {
  FAVOURITE_GROUP,
  filterEntries,
  filterRecipes,
  filterValueLabel,
  type FilterEntry,
} from './helpers'

export type RecipesView = 'list' | 'grid'
export type ClearSource =
  | 'count_line'
  | 'filter_card'
  | 'chip_row'
  | 'empty_state'

export type SortSource = 'sort_filter_card' | 'table_header'

export interface LastAddedFilter {
  group: string
  value: string
  label: string
}

const VIEW_STORAGE_KEY = 'carrot.recipes.view'
const SORT_PARAM = 'sort'
const DIRECTION_PARAM = 'dir'

const readStoredView = (): RecipesView => {
  try {
    return localStorage.getItem(VIEW_STORAGE_KEY) === 'grid' ? 'grid' : 'list'
  } catch {
    return 'list'
  }
}

const writeStoredView = (view: RecipesView) => {
  try {
    localStorage.setItem(VIEW_STORAGE_KEY, view)
  } catch {
    // Storage can be unavailable (private mode); the choice then lasts for the session.
  }
}

const parseSort = (
  params: URLSearchParams
): { sort: SortKey; direction: SortDirection } => {
  const requested = params.get(SORT_PARAM)
  const sort = SORT_KEYS.find((key) => key === requested) ?? DEFAULT_SORT
  const dir = params.get(DIRECTION_PARAM)
  const direction =
    dir === 'asc' || dir === 'desc' ? dir : defaultDirection(sort)

  return { sort, direction }
}

const sameEntry = (a: FilterEntry, b: FilterEntry) =>
  a.group === b.group && a.value === b.value

export const useRecipeBrowseState = (recipes: RecipeOut[]) => {
  const { t } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const location = useLocation()
  const navigate = useNavigate()

  const filters: RecipeFilters = useMemo(
    () => parseRecipeFilters(new URLSearchParams(location.search)),
    [location.search]
  )
  const { sort, direction } = useMemo(
    () => parseSort(new URLSearchParams(location.search)),
    [location.search]
  )
  const [view, setViewState] = useState<RecipesView>(readStoredView)
  const [lastAdded, setLastAdded] = useState<FilterEntry | null>(null)

  const { counts: cookCounts, error: cookCountsError } = useCookCounts(
    activeHouseholdId ?? null,
    sort === 'mostCooked'
  )

  // A non-OK response (a 400 means the device clock is over a day off) falls back to zeros in the UI.
  useEffect(() => {
    const status = getErrorStatus(cookCountsError)
    if (status === null) return
    Sentry.captureMessage('Cook counts request failed', {
      level: 'warning',
      tags: { apiContext: 'cookCounts' },
      extra: { status },
    })
  }, [cookCountsError])

  const go = useCallback(
    (nextFilters: RecipeFilters, nextSort: SortKey, nextDir: SortDirection) => {
      const params = new URLSearchParams(location.search)
      if (nextSort === DEFAULT_SORT) params.delete(SORT_PARAM)
      else params.set(SORT_PARAM, nextSort)
      if (nextDir === defaultDirection(nextSort)) params.delete(DIRECTION_PARAM)
      else params.set(DIRECTION_PARAM, nextDir)
      const search = params.toString()
      navigate(
        recipeFiltersPath(
          { ...location, search: search ? `?${search}` : '' },
          nextFilters
        ),
        { replace: true }
      )
    },
    [location, navigate]
  )

  const updateFilters = useCallback(
    (next: RecipeFilters) => go(next, sort, direction),
    [direction, go, sort]
  )

  const resultCount = useCallback(
    (next: RecipeFilters) => filterRecipes(recipes, next).length,
    [recipes]
  )

  const activeFilterCount = countActiveFilters(filters)

  const setQuery = useCallback(
    (q: string) => updateFilters({ ...filters, q }),
    [filters, updateFilters]
  )

  const toggleFavourite = useCallback(() => {
    const next = { ...filters, favourite: !filters.favourite }
    updateFilters(next)
    if (next.favourite)
      setLastAdded({ group: FAVOURITE_GROUP, value: FAVOURITE_GROUP })
    analytics.track('browse_favourites_toggled', {
      selected: next.favourite,
      result_count: resultCount(next),
    })
  }, [filters, resultCount, updateFilters])

  const toggleFilter = useCallback(
    (group: TaxonomyGroup, slug: string) => {
      const selected = !selectedSlugsFor(filters, group).includes(slug)
      const next = toggleFilterValue(filters, group, slug)
      updateFilters(next)
      if (selected) setLastAdded({ group, value: slug })
      trackGroupValueChange({
        group,
        slug,
        selected,
        resultCount: resultCount(next),
        view,
      })
    },
    [filters, resultCount, updateFilters, view]
  )

  const removeFilter = useCallback(
    (rawGroup: string, value: string) => {
      const group = rawGroup === 'dish_type' ? 'dishType' : rawGroup
      if (group === FAVOURITE_GROUP) {
        if (filters.favourite) toggleFavourite()

        return
      }
      const taxonomyGroup = group as TaxonomyGroup
      if (selectedSlugsFor(filters, taxonomyGroup).includes(value))
        toggleFilter(taxonomyGroup, value)
    },
    [filters, toggleFavourite, toggleFilter]
  )

  const clearDishTypeAndFavourites = useCallback(() => {
    const removed = [
      filters.dishType ? { group: 'dishType', value: filters.dishType } : null,
      filters.favourite
        ? { group: FAVOURITE_GROUP, value: FAVOURITE_GROUP }
        : null,
    ].filter((entry): entry is FilterEntry => entry !== null)
    if (removed.length === 0) return

    const next = { ...filters, dishType: null, favourite: false }
    updateFilters(next)
    for (const entry of removed) {
      if (entry.group === FAVOURITE_GROUP)
        analytics.track('browse_favourites_toggled', {
          selected: false,
          result_count: resultCount(next),
        })
      else
        trackGroupValueChange({
          group: 'dishType',
          slug: entry.value,
          selected: false,
          resultCount: resultCount(next),
          view,
        })
    }
  }, [filters, resultCount, updateFilters, view])

  const clearAll = useCallback(
    (source: ClearSource = 'chip_row') => {
      if (activeFilterCount === 0) return

      updateFilters({ ...EMPTY_FILTERS, q: filters.q })
      setLastAdded(null)
      analytics.track('browse_filters_cleared', {
        active_filter_count: activeFilterCount,
        source,
      })
    },
    [activeFilterCount, filters.q, updateFilters]
  )

  const setSort = useCallback(
    (next: SortKey, source: SortSource = 'sort_filter_card') => {
      const nextDirection =
        next === sort ? flipDirection(direction) : defaultDirection(next)
      go(filters, next, nextDirection)
      analytics.track('browse_sort_changed', {
        sort: analyticsSortName(next),
        source,
      })
    },
    [direction, filters, go, sort]
  )

  const setView = useCallback(
    (next: RecipesView) => {
      if (next === view) return

      setViewState(next)
      writeStoredView(next)
      analytics.track('browse_view_toggled', { view: next })
    },
    [view]
  )

  const visibleRecipes = useMemo(
    () =>
      sortRecipes(filterRecipes(recipes, filters), sort, direction, cookCounts),
    [recipes, filters, sort, direction, cookCounts]
  )

  const lastEntry = useMemo((): FilterEntry | null => {
    const active = filterEntries(filters)

    return (
      (lastAdded &&
        active.find((candidate) => sameEntry(candidate, lastAdded))) ||
      active[active.length - 1] ||
      null
    )
  }, [filters, lastAdded])

  // `group` uses the analytics spelling (e.g. dish_type); removeFilter accepts it.
  const lastAddedFilter = useMemo(
    (): LastAddedFilter | null =>
      lastEntry
        ? {
            group: toAnalyticsFilterGroup(lastEntry.group as TaxonomyGroup),
            value: lastEntry.value,
            label: filterValueLabel(t, lastEntry),
          }
        : null,
    [lastEntry, t]
  )

  const resultCountAfterRemoveLast = useMemo(() => {
    if (!lastEntry) return visibleRecipes.length
    const next =
      lastEntry.group === FAVOURITE_GROUP
        ? { ...filters, favourite: false }
        : toggleFilterValue(
            filters,
            lastEntry.group as TaxonomyGroup,
            lastEntry.value
          )

    return filterRecipes(recipes, next).length
  }, [filters, lastEntry, recipes, visibleRecipes.length])

  return {
    view,
    setView,
    sort,
    direction,
    setSort,
    filters,
    activeFilterCount,
    sortFilterBadgeCount:
      activeFilterCount + (isDefaultSort(sort, direction) ? 0 : 1),
    lastAddedFilter,
    resultCountAfterRemoveLast,
    setQuery,
    toggleFilter,
    toggleFavourite,
    clearDishTypeAndFavourites,
    removeFilter,
    clearAll,
    visibleRecipes,
    totalCount: recipes.length,
  }
}

export type RecipeBrowseState = ReturnType<typeof useRecipeBrowseState>
