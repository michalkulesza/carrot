import { useMemo } from 'react'
import type { RecipeOut } from '@carrot/shared/types'
import {
  activeFilterCount,
  availableGroups,
  facetCounts,
  matchesFilters,
  tileImageFor,
  type BrowseFilterState,
  type DishType,
} from '@carrot/shared/taxonomy'

interface UseBrowseFacetsParams {
  sortedRecipes: RecipeOut[]
  library: RecipeOut[]
  baseRecipes: RecipeOut[]
  filters: BrowseFilterState
  listFilters: BrowseFilterState
  tileOverrides: Record<string, string>
}

const collectMatchingIds = (recipes: RecipeOut[], filters: BrowseFilterState) => {
  const ids = new Set<string>()
  for (const recipe of recipes) if (matchesFilters(recipe, filters)) ids.add(recipe.id)

  return ids
}

export const useBrowseFacets = ({ sortedRecipes, library, baseRecipes, filters, listFilters, tileOverrides }: UseBrowseFacetsParams) => {
  const filtered = useMemo(
    () =>
      activeFilterCount(listFilters) > 0
        ? sortedRecipes.filter((recipe) => matchesFilters(recipe, listFilters))
        : sortedRecipes,
    [sortedRecipes, listFilters],
  )
  const liveMatchIds = useMemo(
    () => (listFilters === filters ? null : collectMatchingIds(sortedRecipes, filters)),
    [listFilters, filters, sortedRecipes],
  )
  const liveMatchCount = liveMatchIds ? liveMatchIds.size : filtered.length
  const counts = useMemo(() => facetCounts(library, filters), [library, filters])
  const available = useMemo(() => availableGroups(baseRecipes), [baseRecipes])
  const tileImages = useMemo(() => {
    const images: Partial<Record<DishType, string | null>> = {}
    for (const dishType of available.dishTypes) images[dishType] = tileImageFor(baseRecipes, dishType, tileOverrides[dishType])

    return images
  }, [baseRecipes, available.dishTypes, tileOverrides])

  return { filtered, liveMatchIds, liveMatchCount, counts, available, tileImages }
}
