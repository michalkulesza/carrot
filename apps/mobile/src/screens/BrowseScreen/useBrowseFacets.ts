import { useMemo } from 'react'
import type { RecipeOut } from '@carrot/shared/types'
import {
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
  hasActiveFilters: boolean
}

export const useBrowseFacets = ({ sortedRecipes, library, baseRecipes, filters, hasActiveFilters }: UseBrowseFacetsParams) => {
  const filtered = useMemo(
    () => (hasActiveFilters ? sortedRecipes.filter((recipe) => matchesFilters(recipe, filters)) : sortedRecipes),
    [sortedRecipes, filters, hasActiveFilters],
  )
  const counts = useMemo(() => facetCounts(library, filters), [library, filters])
  const available = useMemo(() => availableGroups(baseRecipes), [baseRecipes])
  const tileImages = useMemo(() => {
    const images: Partial<Record<DishType, string | null>> = {}
    for (const dishType of available.dishTypes) images[dishType] = tileImageFor(baseRecipes, dishType)

    return images
  }, [baseRecipes, available.dishTypes])

  return { filtered, counts, available, tileImages }
}
