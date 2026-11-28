import { memo, useCallback, useMemo, useState } from 'react'
import { View } from 'react-native'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import {
  EMPTY_FILTERS,
  SHEET_GROUP_ORDER,
  activeFilterCount,
  facetCounts,
  groupLabel,
  matchesFilters,
  selectedSlugsFor,
  toggleFilterValue,
  type BrowseFilterState,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import TaxonomyChipGroup from '../../components/taxonomy/TaxonomyChipGroup'
import { AppText, Button } from '../../components/ui'
import { AppSheet } from '../../components/ui/sheet'
import type { PresentableSheet } from '../../components/ui/usePresentableSheet'
import { space } from '../../theme'
import { sheetStyles } from './sheetStyles'

interface FiltersSheetProps {
  sheet: PresentableSheet
  filters: BrowseFilterState
  library: RecipeOut[]
  onApply: (filters: BrowseFilterState) => void
}

interface FiltersSheetBodyProps {
  filters: BrowseFilterState
  library: RecipeOut[]
  onApply: (filters: BrowseFilterState) => void
  onRequestClose: () => void
}

const SNAP_POINTS = ['83%']
const SINGLE_SELECT: readonly TaxonomyGroup[] = ['dishType', 'time']

const FiltersSheetBody = ({ filters, library, onApply, onRequestClose }: FiltersSheetBodyProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState<BrowseFilterState>(filters)

  const counts = useMemo(() => facetCounts(library, draft), [library, draft])
  const resultCount = useMemo(
    () => library.reduce((sum, recipe) => sum + (matchesFilters(recipe, draft) ? 1 : 0), 0),
    [library, draft],
  )
  const canReset = activeFilterCount(draft) > 0
  const footerStyle = useMemo(
    () => [sheetStyles.footer, { paddingBottom: Math.max(insets.bottom, space.lg) }],
    [insets.bottom],
  )
  const applyLabel = resultCount === 0 ? t('browse.noRecipesButton') : t('browse.showRecipes', { count: resultCount })

  const handleToggle = useCallback(
    (group: TaxonomyGroup, slug: string) => setDraft((current) => toggleFilterValue(current, group, slug)),
    [],
  )

  const handleReset = useCallback(() => setDraft(EMPTY_FILTERS), [])

  const handleApply = useCallback(() => {
    onApply(draft)
    onRequestClose()
  }, [onApply, onRequestClose, draft])

  return (
    <View style={sheetStyles.flex}>
      <BottomSheetScrollView contentContainerStyle={sheetStyles.scrollContent}>
        <View style={sheetStyles.titleRow}>
          <AppText variant="sheetTitle" accessibilityRole="header">
            {t('browse.filters')}
          </AppText>
          <Button label={t('browse.reset')} variant="text" size="sm" onPress={handleReset} disabled={!canReset} />
        </View>
        {SHEET_GROUP_ORDER.map((group) => (
          <TaxonomyChipGroup
            key={group}
            group={group}
            title={groupLabel(t, group)}
            selected={selectedSlugsFor(draft, group)}
            counts={counts[group]}
            disabledWhenZero
            singleSelect={SINGLE_SELECT.includes(group)}
            onToggle={handleToggle}
          />
        ))}
      </BottomSheetScrollView>
      <View style={footerStyle}>
        <Button label={applyLabel} size="xl" fullWidth disabled={resultCount === 0} onPress={handleApply} />
      </View>
    </View>
  )
}

const FiltersSheet = ({ sheet, filters, library, onApply }: FiltersSheetProps) => {
  const handleRequestClose = useCallback(() => sheet.ref.current?.dismiss(), [sheet.ref])

  return (
    <AppSheet ref={sheet.ref} snapPoints={SNAP_POINTS} enableDynamicSizing={false} {...sheet.sheetProps}>
      <FiltersSheetBody filters={filters} library={library} onApply={onApply} onRequestClose={handleRequestClose} />
    </AppSheet>
  )
}

export default memo(FiltersSheet)
