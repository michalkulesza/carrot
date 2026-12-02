import { memo, useMemo } from 'react'
import { Text, View } from 'react-native'
import { BottomSheetView } from '@gorhom/bottom-sheet'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppText } from '../ui'
import { AppSheet } from '../ui/sheet'
import type { PresentableSheet } from '../ui/usePresentableSheet'
import type { ConvertedAmountInfo } from './helpers'
import { styles } from './styles'

const MIN_BOTTOM_PADDING = 34

interface ConvertedAmountSheetProps {
  sheet: PresentableSheet
  info: ConvertedAmountInfo | null
}

const ConvertedAmountSheet = ({ sheet, info }: ConvertedAmountSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  const contentStyle = useMemo(
    () => [styles.sheetContent, { paddingBottom: Math.max(insets.bottom, MIN_BOTTOM_PADDING) }],
    [insets.bottom],
  )

  const originalLine = info ? [info.originalAmount, info.name].filter(Boolean).join(' ') : ''

  return (
    <AppSheet
      ref={sheet.ref}
      accessibilityLabel={t('conversion.sheetLabel')}
      {...sheet.sheetProps}
    >
      <BottomSheetView style={contentStyle}>
        {info ? (
          <>
            <AppText variant="screenTitle" accessibilityRole="header">
              {t(info.titleKey)}
            </AppText>
            <View style={styles.card}>
              <View style={styles.cardBlock}>
                <AppText variant="caption" tone="textTertiary">
                  {t('conversion.originalLabel')}
                </AppText>
                <AppText variant="groupTitle">{originalLine}</AppText>
              </View>
              <View style={styles.separator} />
              <View style={styles.cardBlock}>
                <AppText variant="caption" tone="textTertiary">
                  {t(info.convertedLabelKey)}
                </AppText>
                <View style={styles.convertedRow}>
                  <Text style={styles.approx}>≈</Text>
                  <AppText variant="groupTitle">{info.convertedAmount}</AppText>
                </View>
                <AppText variant="meta" tone="textSecondary">
                  {t(info.noteKey)}
                </AppText>
              </View>
            </View>
          </>
        ) : null}
      </BottomSheetView>
    </AppSheet>
  )
}

export default memo(ConvertedAmountSheet)
