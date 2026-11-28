import { memo, useCallback, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { activeFilters, mostRestrictiveFilter, type ActiveFilter, type BrowseFilterState } from '@carrot/shared/taxonomy'
import { AppText, Button, Card, Pill } from '../../components/ui'
import { palette, radius, space } from '../../theme'
import { getActiveFilterKey, getActiveFilterLabel } from './helpers'

interface NothingMatchesProps {
  library: RecipeOut[]
  filters: BrowseFilterState
  onRemoveFilter: (filter: ActiveFilter) => void
  onRemoveMostRestrictive: (filter: ActiveFilter) => void
  onClearAll: () => void
}

interface FilterChipProps {
  filter: ActiveFilter
  onRemove: (filter: ActiveFilter) => void
}

const ICON_TILE_SIZE = 52

const FilterChip = memo(({ filter, onRemove }: FilterChipProps) => {
  const { t } = useTranslation()

  const label = getActiveFilterLabel(t, filter)
  const handleRemove = useCallback(() => onRemove(filter), [onRemove, filter])

  return (
    <Pill
      label={label}
      size="md"
      onRemove={handleRemove}
      removeAccessibilityLabel={t('browse.removeFilter', { label })}
    />
  )
})

const NothingMatches = ({ library, filters, onRemoveFilter, onRemoveMostRestrictive, onClearAll }: NothingMatchesProps) => {
  const { t } = useTranslation()

  const active = useMemo(() => activeFilters(filters), [filters])
  const restrictive = useMemo(() => mostRestrictiveFilter(library, filters), [library, filters])
  const restrictiveLabel = restrictive ? getActiveFilterLabel(t, restrictive) : null

  const handleRemoveRestrictive = useCallback(() => {
    if (restrictive) onRemoveMostRestrictive(restrictive)
  }, [restrictive, onRemoveMostRestrictive])

  return (
    <View style={styles.container}>
      <Card tone="attention" padding="xl" style={styles.card}>
        <View style={styles.iconTile}>
          <SymbolView name="magnifyingglass" size={24} weight="semibold" tintColor={palette.actionText} />
        </View>
        <AppText variant="sectionHeading" style={styles.centered}>
          {t('browse.emptyTitle')}
        </AppText>
        <AppText variant="body" tone="textSecondary" style={styles.centered}>
          {t('browse.emptyBody')}
        </AppText>
        <View style={styles.chips}>
          {active.map((filter) => (
            <FilterChip key={getActiveFilterKey(filter)} filter={filter} onRemove={onRemoveFilter} />
          ))}
        </View>
        <View style={styles.actions}>
          {restrictiveLabel ? (
            <Button
              label={t('browse.removeFilter', { label: restrictiveLabel })}
              size="lg"
              fullWidth
              onPress={handleRemoveRestrictive}
            />
          ) : null}
          <Button label={t('browse.clearAll')} variant="secondary" size="lg" fullWidth onPress={onClearAll} />
        </View>
      </Card>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: space.xl, paddingTop: space.lg },
  card: { alignItems: 'center', gap: space.md, borderRadius: radius.card },
  iconTile: {
    width: ICON_TILE_SIZE,
    height: ICON_TILE_SIZE,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.background,
  },
  centered: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  actions: { alignSelf: 'stretch', gap: space.sm, paddingTop: space.xs },
})

export default memo(NothingMatches)
