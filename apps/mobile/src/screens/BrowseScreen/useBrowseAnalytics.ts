import { useCallback, useRef } from 'react'
import { analytics, filterStateKey, toAnalyticsFilterGroup, trackGroupValueChange } from '@carrot/shared/analytics'
import { useEmptyStateTracking, useSearchTracking } from '@carrot/shared/hooks/useBrowseTracking'
import type { RecipeOut } from '@carrot/shared/types'
import {
  EMPTY_FILTERS,
  activeFilterCount,
  clearFilterGroup,
  matchesFilters,
  removeFilter,
  selectedSlugsFor,
  toggleFilterValue,
  type ActiveFilter,
  type BrowseFilterState,
  type TaxonomyGroup,
  type TimeBucket,
} from '@carrot/shared/taxonomy'
import type { BrowseView } from '../../storage/browseView'
import type { SortMode } from './helpers'

type ClearSource = 'count_line' | 'empty_state' | 'filters_sheet'

interface BrowseAnalyticsHandlers {
  setSort: (sort: SortMode) => void
  toggleGroupValue: (group: TaxonomyGroup, slug: string) => void
  toggleFavourites: () => void
  clearGroup: (group: TaxonomyGroup) => void
  setTime: (time: TimeBucket | null) => void
  removeActiveFilter: (filter: ActiveFilter) => void
  applyFilters: (next: BrowseFilterState) => void
  clearFilters: () => void
}

interface UseBrowseAnalyticsParams {
  filters: BrowseFilterState & { sort: SortMode }
  library: RecipeOut[]
  view: BrowseView
  handlers: BrowseAnalyticsHandlers
  trimmedQuery: string
  literalCount: number
  semanticCount: number
  isSemanticLoading: boolean
  isEmptyBecauseOfFilters: boolean
}

const countMatches = (library: RecipeOut[], state: BrowseFilterState) =>
  library.reduce((sum, recipe) => sum + (matchesFilters(recipe, state) ? 1 : 0), 0)

const describeFilter = (filter: ActiveFilter): { group: TaxonomyGroup | 'favourite'; slug: string } => {
  if (filter.kind === 'favourite') return { group: 'favourite', slug: '' }
  if (filter.kind === 'chip') return { group: filter.group, slug: filter.slug }

  return { group: filter.kind, slug: filter.slug }
}

export const useBrowseAnalytics = ({
  filters,
  library,
  view,
  handlers,
  trimmedQuery,
  literalCount,
  semanticCount,
  isSemanticLoading,
  isEmptyBecauseOfFilters,
}: UseBrowseAnalyticsParams) => {
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  const filtersRef = useRef(filters)
  filtersRef.current = filters
  const libraryRef = useRef(library)
  libraryRef.current = library
  const viewRef = useRef(view)
  viewRef.current = view

  const trackGroupChange = useCallback((group: TaxonomyGroup, slug: string, selected: boolean, next: BrowseFilterState) => {
    trackGroupValueChange({
      group,
      slug,
      selected,
      resultCount: countMatches(libraryRef.current, next),
      view: viewRef.current,
    })
  }, [])

  const toggleGroupValue = useCallback(
    (group: TaxonomyGroup, slug: string) => {
      const before = filtersRef.current
      const selected = !selectedSlugsFor(before, group).includes(slug)
      const next = toggleFilterValue(before, group, slug)
      filtersRef.current = next

      handlersRef.current.toggleGroupValue(group, slug)
      trackGroupChange(group, slug, selected, next)
    },
    [trackGroupChange],
  )

  const setTime = useCallback(
    (time: TimeBucket | null) => {
      const before = filtersRef.current
      if (time === before.time) return

      const next = { ...before, time }
      filtersRef.current = next

      handlersRef.current.setTime(time)
      trackGroupChange('time', time ?? before.time ?? '', time !== null, next)
    },
    [trackGroupChange],
  )

  const toggleFavourites = useCallback(() => {
    const before = filtersRef.current
    const next = { ...before, favourite: !before.favourite }
    filtersRef.current = next

    handlersRef.current.toggleFavourites()
    analytics.track('browse_favourites_toggled', {
      selected: next.favourite,
      result_count: countMatches(libraryRef.current, next),
    })
  }, [])

  const removeActiveFilter = useCallback(
    (filter: ActiveFilter) => {
      const before = filtersRef.current
      const next = { ...removeFilter(before, filter), sort: before.sort }
      filtersRef.current = next

      handlersRef.current.removeActiveFilter(filter)

      const { group, slug } = describeFilter(filter)
      if (group === 'favourite') {
        analytics.track('browse_favourites_toggled', { selected: false, result_count: countMatches(libraryRef.current, next) })
        return
      }
      trackGroupChange(group, slug, false, next)
    },
    [trackGroupChange],
  )

  const removeMostRestrictive = useCallback(
    (filter: ActiveFilter) => {
      const before = filtersRef.current
      const next = { ...removeFilter(before, filter), sort: before.sort }
      filtersRef.current = next

      handlersRef.current.removeActiveFilter(filter)

      const { group, slug } = describeFilter(filter)
      analytics.track('browse_most_restrictive_removed', {
        filter_group: toAnalyticsFilterGroup(group),
        filter_value: group === 'favourite' ? 'favourite' : slug,
        result_count: countMatches(libraryRef.current, next),
      })
    },
    [],
  )

  const clearGroup = useCallback(
    (group: TaxonomyGroup) => {
      const before = filtersRef.current
      const removed = selectedSlugsFor(before, group)
      if (removed.length === 0) return

      const next = clearFilterGroup(before, group)
      filtersRef.current = next

      handlersRef.current.clearGroup(group)
      for (const slug of removed) trackGroupChange(group, slug, false, next)
    },
    [trackGroupChange],
  )

  const trackCleared = useCallback((before: BrowseFilterState, source: ClearSource) => {
    analytics.track('browse_filters_cleared', { active_filter_count: activeFilterCount(before), source })
  }, [])

  const clearFiltersFrom = useCallback(
    (source: 'count_line' | 'empty_state') => {
      const before = filtersRef.current
      if (activeFilterCount(before) === 0) return

      filtersRef.current = { ...EMPTY_FILTERS, sort: before.sort }
      handlersRef.current.clearFilters()
      trackCleared(before, source)
    },
    [trackCleared],
  )

  const clearFromCountLine = useCallback(() => clearFiltersFrom('count_line'), [clearFiltersFrom])
  const clearFromEmptyState = useCallback(() => clearFiltersFrom('empty_state'), [clearFiltersFrom])

  const applyFilters = useCallback(
    (draft: BrowseFilterState) => {
      const before = filtersRef.current
      if (filterStateKey(draft) === filterStateKey(before)) return

      filtersRef.current = { ...draft, sort: before.sort }
      handlersRef.current.applyFilters(draft)

      if (activeFilterCount(draft) === 0) {
        trackCleared(before, 'filters_sheet')
        return
      }
      analytics.track('browse_filters_sheet_applied', {
        active_filter_count: activeFilterCount(draft),
        result_count: countMatches(libraryRef.current, draft),
      })
    },
    [trackCleared],
  )

  const setSort = useCallback(
    (sort: SortMode) => {
      if (sort === filtersRef.current.sort) return

      filtersRef.current = { ...filtersRef.current, sort }
      handlersRef.current.setSort(sort)
      analytics.track('browse_sort_changed', { sort })
    },
    [],
  )

  useEmptyStateTracking(isEmptyBecauseOfFilters, filters)
  useSearchTracking({ query: trimmedQuery, isLoading: isSemanticLoading, literalCount, semanticCount })

  return {
    toggleGroupValue,
    setTime,
    toggleFavourites,
    removeActiveFilter,
    removeMostRestrictive,
    clearGroup,
    clearFromCountLine,
    clearFromEmptyState,
    applyFilters,
    setSort,
  }
}
