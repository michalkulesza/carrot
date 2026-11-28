import { memo } from 'react'
import { type LayoutChangeEvent, ScrollView, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { selectedSlugsFor, type BrowseFilterState, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import { FilterPill } from '../../components/ui'
import { screenGutter, space } from '../../theme'
import CategoryFilterChip from './CategoryFilterChip'

interface FilterBarProps {
  groups: readonly TaxonomyGroup[]
  filters: BrowseFilterState
  onToggleGroupValue: (group: TaxonomyGroup, slug: string) => void
  onClearGroup: (group: TaxonomyGroup) => void
  onToggleFavourites: () => void
  top: number
  onLayout: (event: LayoutChangeEvent) => void
}

const FilterBar = ({
  groups,
  filters,
  onToggleGroupValue,
  onClearGroup,
  onToggleFavourites,
  top,
  onLayout,
}: FilterBarProps) => {
  const { t } = useTranslation()

  return (
    <View style={[styles.bar, { top }]} onLayout={onLayout}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content}>
        <FilterPill
          icon="star.fill"
          active={filters.favourite}
          onPress={onToggleFavourites}
          accessibilityLabel={t('recipes.filterFavourites')}
        />
        {groups.map((group) => (
          <CategoryFilterChip
            key={group}
            group={group}
            selected={selectedSlugsFor(filters, group)}
            onToggle={onToggleGroupValue}
            onClearGroup={onClearGroup}
          />
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0 },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: screenGutter,
    paddingTop: space.xs,
    paddingBottom: space.md,
  },
})

export default memo(FilterBar)
