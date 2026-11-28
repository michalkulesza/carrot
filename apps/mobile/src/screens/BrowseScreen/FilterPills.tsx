import { memo, useMemo } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import {
  PILL_GROUP_ORDER,
  selectedSlugsFor,
  type BrowseFilterState,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { FilterPill } from '../../components/ui'
import { screenGutter, useMotion } from '../../theme'
import GroupFilterPill from './GroupFilterPill'
import { PILLS_GAP } from './helpers'

const FAVOURITE_ICON_SIZE = 14

interface FilterPillsProps {
  filters: BrowseFilterState
  activeCount: number
  availableGroups: readonly TaxonomyGroup[]
  hasFavourites: boolean
  onOpenFilters: () => void
  onToggleFavourites: () => void
  onOpenGroup: (group: TaxonomyGroup) => void
  onClearGroup: (group: TaxonomyGroup) => void
}

const FilterPills = ({
  filters,
  activeCount,
  availableGroups,
  hasFavourites,
  onOpenFilters,
  onToggleFavourites,
  onOpenGroup,
  onClearGroup,
}: FilterPillsProps) => {
  const { t } = useTranslation()
  const motion = useMotion()

  const visibleGroups = useMemo(
    () => PILL_GROUP_ORDER.filter((group) => availableGroups.includes(group)),
    [availableGroups],
  )
  const filtersLabel = t('browse.filters')
  const filtersAccessibilityLabel = activeCount > 0 ? `${filtersLabel}, ${activeCount}` : filtersLabel
  const showFavourites = hasFavourites || filters.favourite

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}
    >
      <FilterPill
        variant="solid"
        icon="slider.horizontal.3"
        label={filtersLabel}
        badge={activeCount}
        active={false}
        onPress={onOpenFilters}
        accessibilityLabel={filtersAccessibilityLabel}
      />
      {showFavourites ? (
        <FilterPill
          icon="star.fill"
          iconSize={FAVOURITE_ICON_SIZE}
          label={t('recipes.filterFavourites')}
          active={filters.favourite}
          onPress={onToggleFavourites}
          accessibilityLabel={t('recipes.filterFavourites')}
          entering={motion.fade}
          exiting={motion.exiting}
        />
      ) : null}
      {visibleGroups.map((group) => (
        <GroupFilterPill
          key={group}
          group={group}
          selected={selectedSlugsFor(filters, group)}
          onOpen={onOpenGroup}
          onClear={onClearGroup}
        />
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: { overflow: 'visible' },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: PILLS_GAP,
    paddingHorizontal: screenGutter,
  },
})

export default memo(FilterPills)
