import { memo, useMemo } from 'react'
import { BottomSheetView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { groupLabel, type TaxonomyGroup } from '@carrot/shared/taxonomy'
import TaxonomyChipGroup from '../../components/taxonomy/TaxonomyChipGroup'
import { AppText } from '../../components/ui'
import { AppSheet } from '../../components/ui/sheet'
import type { PresentableSheet } from '../../components/ui/usePresentableSheet'
import { sheetMinHeight, space } from '../../theme'
import { sheetStyles } from './sheetStyles'

interface GroupSheetProps {
  sheet: PresentableSheet
  group: TaxonomyGroup
  selected: readonly string[]
  counts: Record<string, number>
  onToggle: (group: TaxonomyGroup, slug: string) => void
}

const GroupSheet = ({ sheet, group, selected, counts, onToggle }: GroupSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  const bodyStyle = useMemo(
    () => [
      sheetStyles.body,
      { minHeight: sheetMinHeight, paddingBottom: Math.max(insets.bottom, space.lg) },
    ],
    [insets.bottom],
  )

  return (
    <AppSheet ref={sheet.ref} {...sheet.sheetProps}>
      <BottomSheetView style={bodyStyle}>
        <AppText variant="sheetTitle" accessibilityRole="header">
          {groupLabel(t, group)}
        </AppText>
        <TaxonomyChipGroup
          group={group}
          selected={selected}
          counts={counts}
          disabledWhenZero
          onToggle={onToggle}
        />
      </BottomSheetView>
    </AppSheet>
  )
}

export default memo(GroupSheet)
