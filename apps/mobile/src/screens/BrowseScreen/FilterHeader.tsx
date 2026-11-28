import { memo, useMemo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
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
  SLIM_BLOCK_HEIGHT,
  SLIM_GAP,
  SLIM_PAD_BOTTOM,
  SLIM_PAD_TOP,
  TILES_BLOCK_HEIGHT,
  TILES_GAP,
  TILES_PAD_BOTTOM,
  TILES_PAD_TOP,
} from './helpers'

interface FilterHeaderProps {
  top: number
  collapseProgress: SharedValue<number>
  filters: BrowseFilterState
  activeCount: number
  dishTypes: readonly DishType[]
  dishTypeCounts: Record<string, number>
  tileImages: Partial<Record<DishType, string | null>>
  availableGroups: readonly TaxonomyGroup[]
  hasFavourites: boolean
  onToggleDishType: (dishType: DishType) => void
  onChangeTileThumbnail: (dishType: DishType) => void
  onOpenFilters: () => void
  onToggleFavourites: () => void
  onOpenGroup: (group: TaxonomyGroup) => void
  onClearGroup: (group: TaxonomyGroup) => void
}

const FilterHeader = ({
  top,
  collapseProgress,
  filters,
  activeCount,
  dishTypes,
  dishTypeCounts,
  tileImages,
  availableGroups,
  hasFavourites,
  onToggleDishType,
  onChangeTileThumbnail,
  onOpenFilters,
  onToggleFavourites,
  onOpenGroup,
  onClearGroup,
}: FilterHeaderProps) => {
  const hasTiles = dishTypes.length > 0
  const selectedDishType = filters.dishType

  const tilesStyle = useAnimatedStyle(() => ({
    height: interpolate(collapseProgress.value, [0, 1], [TILES_BLOCK_HEIGHT, 0], Extrapolation.CLAMP),
    opacity: interpolate(collapseProgress.value, [0, 0.6], [1, 0], Extrapolation.CLAMP),
  }))
  const slimStyle = useAnimatedStyle(() => ({
    height: interpolate(collapseProgress.value, [0, 1], [0, SLIM_BLOCK_HEIGHT], Extrapolation.CLAMP),
    opacity: interpolate(collapseProgress.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
  }))
  const containerStyle = useMemo(
    () => [styles.container, { top, paddingTop: hasTiles ? 0 : NO_TILES_PAD_TOP }],
    [top, hasTiles],
  )

  return (
    <View style={containerStyle} pointerEvents="box-none">
      {hasTiles ? (
        <>
          <Animated.View style={[styles.clip, tilesStyle]} pointerEvents="box-none">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tiles}
              keyboardShouldPersistTaps="handled"
            >
              {dishTypes.map((dishType) => (
                <DishTypeTile
                  key={dishType}
                  dishType={dishType}
                  count={dishTypeCounts[dishType] ?? 0}
                  imageUrl={tileImages[dishType] ?? null}
                  selected={selectedDishType === dishType}
                  dimmed={selectedDishType !== null && selectedDishType !== dishType}
                  onPress={onToggleDishType}
                  onChangeThumbnail={onChangeTileThumbnail}
                />
              ))}
            </ScrollView>
          </Animated.View>
          <Animated.View style={[styles.clip, slimStyle]} pointerEvents="box-none">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.slim}
              keyboardShouldPersistTaps="handled"
            >
              {dishTypes.map((dishType) => (
                <DishTypeSlimPill
                  key={dishType}
                  dishType={dishType}
                  imageUrl={tileImages[dishType] ?? null}
                  selected={selectedDishType === dishType}
                  onPress={onToggleDishType}
                  onChangeThumbnail={onChangeTileThumbnail}
                />
              ))}
            </ScrollView>
          </Animated.View>
        </>
      ) : null}
      <FilterPills
        filters={filters}
        activeCount={activeCount}
        availableGroups={availableGroups}
        hasFavourites={hasFavourites}
        onOpenFilters={onOpenFilters}
        onToggleFavourites={onToggleFavourites}
        onOpenGroup={onOpenGroup}
        onClearGroup={onClearGroup}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 0, right: 0, paddingBottom: PILLS_PAD_BOTTOM },
  clip: { overflow: 'hidden' },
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

export default memo(FilterHeader)
