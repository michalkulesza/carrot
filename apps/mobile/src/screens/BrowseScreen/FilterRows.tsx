import { memo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import {
  type BrowseFilterState,
  type DishType,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import DishTypeSlimPill from '../../components/taxonomy/DishTypeSlimPill'
import DishTypeTile from '../../components/taxonomy/DishTypeTile'
import { screenGutter } from '../../theme'
import FilterPills from './FilterPills'
import {
  NO_TILES_PAD_TOP,
  PILLS_PAD_BOTTOM,
  SLIM_GAP,
  SLIM_PAD_BOTTOM,
  SLIM_PAD_TOP,
  TILES_GAP,
  TILES_PAD_BOTTOM,
  TILES_PAD_TOP,
} from './helpers'

export interface FilterRowsProps {
  variant: 'full' | 'mini'
  filters: BrowseFilterState
  libraryCount: number
  dishTypes: readonly DishType[]
  dishTypeCounts: Record<string, number>
  tileImages: Partial<Record<DishType, string | null>>
  availableGroups: readonly TaxonomyGroup[]
  hasFavourites: boolean
  onToggleDishType: (dishType: DishType) => void
  onChangeTileThumbnail: (dishType: DishType) => void
  onClearDishType: () => void
  onToggleFavourites: () => void
  onOpenGroup: (group: TaxonomyGroup) => void
}

type DishTypeRowProps = Pick<
  FilterRowsProps,
  'variant' | 'filters' | 'libraryCount' | 'dishTypes' | 'dishTypeCounts' | 'tileImages' | 'onToggleDishType' | 'onChangeTileThumbnail' | 'onClearDishType'
>

const DishTypeRow = ({
  variant,
  filters,
  libraryCount,
  dishTypes,
  dishTypeCounts,
  tileImages,
  onToggleDishType,
  onChangeTileThumbnail,
  onClearDishType,
}: DishTypeRowProps) => {
  const isFull = variant === 'full'
  const selectedDishType = filters.dishType
  const contentStyle = isFull ? styles.tiles : styles.slim

  const renderDishType = (dishType: DishType) => {
    const imageUrl = tileImages[dishType] ?? null
    const selected = selectedDishType === dishType

    if (!isFull) {
      return (
        <DishTypeSlimPill
          key={dishType}
          dishType={dishType}
          imageUrl={imageUrl}
          selected={selected}
          onPress={onToggleDishType}
          onChangeThumbnail={onChangeTileThumbnail}
        />
      )
    }

    return (
      <DishTypeTile
        key={dishType}
        dishType={dishType}
        count={dishTypeCounts[dishType] ?? 0}
        imageUrl={imageUrl}
        selected={selected}
        dimmed={selectedDishType !== null && !selected}
        onPress={onToggleDishType}
        onChangeThumbnail={onChangeTileThumbnail}
      />
    )
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={contentStyle}
      keyboardShouldPersistTaps="handled"
    >
      {isFull ? (
        <DishTypeTile variant="all" count={libraryCount} selected={selectedDishType === null} onPress={onClearDishType} />
      ) : (
        <DishTypeSlimPill variant="all" selected={selectedDishType === null} onPress={onClearDishType} />
      )}
      {dishTypes.map(renderDishType)}
    </ScrollView>
  )
}

const FilterRows = ({ availableGroups, hasFavourites, onToggleFavourites, onOpenGroup, ...rowProps }: FilterRowsProps) => {
  const hasTiles = rowProps.dishTypes.length > 0
  const containerStyle = hasTiles ? styles.container : styles.containerNoTiles

  return (
    <View style={containerStyle}>
      {hasTiles ? <DishTypeRow {...rowProps} /> : null}
      <FilterPills
        filters={rowProps.filters}
        availableGroups={availableGroups}
        hasFavourites={hasFavourites}
        onToggleFavourites={onToggleFavourites}
        onOpenGroup={onOpenGroup}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingBottom: PILLS_PAD_BOTTOM },
  containerNoTiles: { paddingTop: NO_TILES_PAD_TOP, paddingBottom: PILLS_PAD_BOTTOM },
  tiles: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: TILES_GAP,
    paddingHorizontal: screenGutter,
    paddingTop: TILES_PAD_TOP,
    paddingBottom: TILES_PAD_BOTTOM,
  },
  slim: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SLIM_GAP,
    paddingHorizontal: screenGutter,
    paddingTop: SLIM_PAD_TOP,
    paddingBottom: SLIM_PAD_BOTTOM,
  },
})

export default memo(FilterRows)
