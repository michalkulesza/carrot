import { memo, useCallback, useMemo } from 'react'
import { StyleSheet } from 'react-native'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import {
  SHEET_GROUP_ORDER,
  groupLabel,
  taxonomySlugsFor,
  toggleTaxonomySlug,
  type RecipeTaxonomy,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import { AppText } from '../ui'
import { PersistentSheet } from '../ui/sheet'
import type { PresentableSheet } from '../ui/usePresentableSheet'
import { screenGutter, space } from '../../theme'
import TaxonomyChipGroup from './TaxonomyChipGroup'

type EditableGroup = Exclude<TaxonomyGroup, 'time'>

interface TaxonomyEditorSheetProps {
  sheet: PresentableSheet
  taxonomy: RecipeTaxonomy
  onChange: (taxonomy: RecipeTaxonomy) => void
}

const SECTION_GAP = 18
const SNAP_POINTS = ['83%']
const EDITABLE_GROUPS = SHEET_GROUP_ORDER.filter((group): group is EditableGroup => group !== 'time')

const TaxonomyEditorSheet = ({ sheet, taxonomy, onChange }: TaxonomyEditorSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  const contentStyle = useMemo(
    () => [styles.content, { paddingBottom: Math.max(insets.bottom, space.lg) + space.lg }],
    [insets.bottom],
  )

  const handleToggle = useCallback(
    (group: TaxonomyGroup, slug: string) => onChange(toggleTaxonomySlug(taxonomy, group as EditableGroup, slug)),
    [taxonomy, onChange],
  )

  return (
    <PersistentSheet sheet={sheet} snapPoints={SNAP_POINTS} enableDynamicSizing={false}>
      <BottomSheetScrollView scrollsToTop={false} contentContainerStyle={contentStyle}>
        <AppText variant="sheetTitle" accessibilityRole="header">
          {t('taxonomy.editTags')}
        </AppText>
        {EDITABLE_GROUPS.map((group) => (
          <TaxonomyChipGroup
            key={group}
            group={group}
            title={groupLabel(t, group)}
            hint={group === 'diet' ? t('taxonomy.allergyHint') : undefined}
            selected={taxonomySlugsFor(taxonomy, group)}
            onToggle={handleToggle}
            singleSelect={group === 'dishType'}
          />
        ))}
      </BottomSheetScrollView>
    </PersistentSheet>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: screenGutter, paddingTop: space.sm, gap: SECTION_GAP },
})

export default memo(TaxonomyEditorSheet)
