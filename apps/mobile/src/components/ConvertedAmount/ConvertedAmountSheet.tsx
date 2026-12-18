import { memo, useMemo } from 'react'
import { Text, View } from 'react-native'
import { BottomSheetView } from '@gorhom/bottom-sheet'
import { useTranslation } from 'react-i18next'
import { AppText } from '../ui'
import { PersistentSheet } from '../ui/sheet'
import type { PresentableSheet } from '../ui/usePresentableSheet'
import { useSheetBottomPadding } from '../ui/useSheetBottomPadding'
import type { ConvertedAmountInfo } from './helpers'
import { styles } from './styles'

interface ConvertedAmountSheetProps {
  sheet: PresentableSheet
  info: ConvertedAmountInfo | null
}

const ConvertedAmountSheet = ({ sheet, info }: ConvertedAmountSheetProps) => {
  const { t } = useTranslation()
  const paddingBottom = useSheetBottomPadding()

  const contentStyle = useMemo(() => [styles.sheetContent, { paddingBottom }], [paddingBottom])

  const originalLine = info ? [info.originalAmount, info.name].filter(Boolean).join(' ') : ''

  return (
    <PersistentSheet sheet={sheet} accessibilityLabel={t('conversion.sheetLabel')}>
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
    </PersistentSheet>
  )
}

export default memo(ConvertedAmountSheet)
