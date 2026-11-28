import { useMemo } from 'react'
import type { BrowseFilterState, DishType, TaxonomyGroup } from '@carrot/shared/taxonomy'
import type { FilterRowsProps } from './FilterRows'

type SharedRowsProps = Omit<FilterRowsProps, 'variant'>

interface UseFilterRowsPropsParams {
  filters: BrowseFilterState
  libraryCount: number
  dishTypes: readonly DishType[]
  dishTypeCounts: Record<string, number>
  tileImages: SharedRowsProps['tileImages']
  availableGroups: readonly TaxonomyGroup[]
  hasFavourites: boolean
  onToggleDishType: SharedRowsProps['onToggleDishType']
  onChangeTileThumbnail: SharedRowsProps['onChangeTileThumbnail']
  onClearDishType: () => void
  onToggleFavourites: () => void
  onOpenGroup: SharedRowsProps['onOpenGroup']
}

export const useFilterRowsProps = (params: UseFilterRowsPropsParams): SharedRowsProps => {
  const {
    filters,
    libraryCount,
    dishTypes,
    dishTypeCounts,
    tileImages,
    availableGroups,
    hasFavourites,
    onToggleDishType,
    onChangeTileThumbnail,
    onClearDishType,
    onToggleFavourites,
    onOpenGroup,
  } = params

  return useMemo(
    () => ({
      filters,
      libraryCount,
      dishTypes,
      dishTypeCounts,
      tileImages,
      availableGroups,
      hasFavourites,
      onToggleDishType,
      onChangeTileThumbnail,
      onClearDishType,
      onToggleFavourites,
      onOpenGroup,
    }),
    [
      filters,
      libraryCount,
      dishTypes,
      dishTypeCounts,
      tileImages,
      availableGroups,
      hasFavourites,
      onToggleDishType,
      onChangeTileThumbnail,
      onClearDishType,
      onToggleFavourites,
      onOpenGroup,
    ],
  )
}
