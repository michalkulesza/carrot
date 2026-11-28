import { memo, useCallback, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { groupLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import TaxonomyOptions from '../../components/taxonomy/TaxonomyOptions'
import { AppText } from '../../components/ui'
import { AppSheet } from '../../components/ui/sheet'
import type { PresentableSheet } from '../../components/ui/usePresentableSheet'
import { screenGutter, sheetMinHeight, space } from '../../theme'
import GroupSheetFooter from './GroupSheetFooter'

interface GroupSheetProps {
  sheet: PresentableSheet
  group: TaxonomyGroup
  selected: readonly string[]
  counts: Record<string, number>
  resultCount: number
  onToggle: (group: TaxonomyGroup, slug: string) => void
  onClear: (group: TaxonomyGroup) => void
}

const GroupSheet = ({ sheet, group, selected, counts, resultCount, onToggle, onClear }: GroupSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  const title = group === 'method' ? t('taxonomy.methodSheetTitle') : groupLabel(t, group)
  const hint = t(`taxonomy.hint.${group}`, { defaultValue: '' })
  const contentStyle = useMemo(
    () => [styles.content, { minHeight: sheetMinHeight, paddingBottom: Math.max(insets.bottom, space.lg) }],
    [insets.bottom],
  )

  const handleClear = useCallback(() => onClear(group), [onClear, group])
  const handleShow = useCallback(() => sheet.ref.current?.dismiss(), [sheet.ref])

  return (
    <AppSheet ref={sheet.ref} {...sheet.sheetProps}>
      <BottomSheetScrollView contentContainerStyle={contentStyle}>
        <View style={styles.header}>
          <AppText variant="sectionHeading" accessibilityRole="header">
            {title}
          </AppText>
          {hint ? (
            <AppText variant="meta" tone="textSecondary">
              {hint}
            </AppText>
          ) : null}
        </View>
        <TaxonomyOptions group={group} selected={selected} counts={counts} onToggle={onToggle} />
        <GroupSheetFooter
          canClear={selected.length > 0}
          resultCount={resultCount}
          onClear={handleClear}
          onShow={handleShow}
        />
      </BottomSheetScrollView>
    </AppSheet>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: screenGutter, paddingTop: space.sm },
  header: { gap: 3, marginBottom: 18 },
})

export default memo(GroupSheet)
