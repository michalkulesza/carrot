import { memo, useCallback, useMemo } from 'react'
import { useWindowDimensions } from 'react-native'
import { BottomSheetView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { groupLabel, type TaxonomyGroup, type TimeBucket } from '@carrot/shared/taxonomy'
import TaxonomyChipGroup from '../../components/taxonomy/TaxonomyChipGroup'
import { AppText } from '../../components/ui'
import { AppSheet } from '../../components/ui/sheet'
import type { PresentableSheet } from '../../components/ui/usePresentableSheet'
import { space } from '../../theme'
import { sheetStyles } from './sheetStyles'

interface TimeSheetProps {
  sheet: PresentableSheet
  time: TimeBucket | null
  counts: Record<string, number>
  onChange: (time: TimeBucket | null) => void
}

const MIN_HEIGHT_RATIO = 1 / 2

const TimeSheet = ({ sheet, time, counts, onChange }: TimeSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()

  const bodyStyle = useMemo(
    () => [
      sheetStyles.body,
      { minHeight: windowHeight * MIN_HEIGHT_RATIO, paddingBottom: Math.max(insets.bottom, space.lg) },
    ],
    [windowHeight, insets.bottom],
  )
  const selected = useMemo(() => (time ? [time] : []), [time])

  const handleToggle = useCallback(
    (_group: TaxonomyGroup, slug: string) => onChange(slug === time ? null : (slug as TimeBucket)),
    [onChange, time],
  )

  return (
    <AppSheet ref={sheet.ref} {...sheet.sheetProps}>
      <BottomSheetView style={bodyStyle}>
        <AppText variant="sheetTitle" accessibilityRole="header">
          {groupLabel(t, 'time')}
        </AppText>
        <TaxonomyChipGroup
          group="time"
          selected={selected}
          counts={counts}
          disabledWhenZero
          singleSelect
          onToggle={handleToggle}
        />
      </BottomSheetView>
    </AppSheet>
  )
}

export default memo(TimeSheet)
