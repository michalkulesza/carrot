import { useCallback, useEffect, useState } from 'react'
import { useLocalSearchParams, usePathname, useRouter } from 'expo-router'
import {
  EMPTY_FILTERS,
  clearFilterGroup,
  removeFilter,
  toggleFilterValue,
  type ActiveFilter,
  type BrowseFilterState,
  type TaxonomyGroup,
  type TimeBucket,
} from '@carrot/shared/taxonomy'
import { DEFAULT_FILTERS, PRESET_FILTERS, isBrowsePreset, type BrowseFilters, type SortMode } from './helpers'

const OTHER_TAB_PATHS = ['/home', '/meal-plan', '/shopping', '/settings']

const isOtherTabPath = (pathname: string) =>
  OTHER_TAB_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))

// "See all" on Home opens Browse with temporary filters that are dropped on the next tab switch,
// so the user's own filters come back untouched.
export const useBrowseFilters = (onPresetApplied: () => void) => {
  const router = useRouter()
  const pathname = usePathname()
  const { preset, presetAt } = useLocalSearchParams<{ preset?: string; presetAt?: string }>()
  const [savedFilters, setSavedFilters] = useState<BrowseFilters>(DEFAULT_FILTERS)
  const [presetFilters, setPresetFilters] = useState<BrowseFilters | null>(null)
  const isPresetActive = presetFilters !== null

  useEffect(() => {
    if (isOtherTabPath(pathname)) setPresetFilters(null)
  }, [pathname])

  useEffect(() => {
    if (!presetAt || !isBrowsePreset(preset)) return

    setPresetFilters(PRESET_FILTERS[preset])
    onPresetApplied()
    router.setParams({ preset: undefined, presetAt: undefined })
  }, [preset, presetAt, onPresetApplied, router])

  const updateFilters = useCallback(
    (update: (current: BrowseFilters) => BrowseFilters) => {
      if (isPresetActive) setPresetFilters((current) => current && update(current))
      else setSavedFilters(update)
    },
    [isPresetActive],
  )

  const setSort = useCallback((sort: SortMode) => updateFilters((current) => ({ ...current, sort })), [updateFilters])

  const toggleGroupValue = useCallback(
    (group: TaxonomyGroup, slug: string) => updateFilters((current) => toggleFilterValue(current, group, slug)),
    [updateFilters],
  )

  const clearGroup = useCallback(
    (group: TaxonomyGroup) => updateFilters((current) => clearFilterGroup(current, group)),
    [updateFilters],
  )

  const toggleFavourites = useCallback(
    () => updateFilters((current) => ({ ...current, favourite: !current.favourite })),
    [updateFilters],
  )

  const setTime = useCallback(
    (time: TimeBucket | null) => updateFilters((current) => ({ ...current, time })),
    [updateFilters],
  )

  const removeActiveFilter = useCallback(
    (filter: ActiveFilter) => updateFilters((current) => ({ ...removeFilter(current, filter), sort: current.sort })),
    [updateFilters],
  )

  const applyFilters = useCallback(
    (next: BrowseFilterState) => updateFilters((current) => ({ ...next, sort: current.sort })),
    [updateFilters],
  )

  const clearFilters = useCallback(
    () => updateFilters((current) => ({ ...EMPTY_FILTERS, sort: current.sort })),
    [updateFilters],
  )

  return {
    filters: presetFilters ?? savedFilters,
    setSort,
    toggleGroupValue,
    toggleFavourites,
    clearGroup,
    setTime,
    removeActiveFilter,
    applyFilters,
    clearFilters,
  }
}
