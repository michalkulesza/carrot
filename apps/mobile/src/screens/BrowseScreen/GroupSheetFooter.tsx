import { memo, useCallback, useMemo } from 'react'
import { Pressable, StyleSheet, View, type PressableStateCallbackType } from 'react-native'
import { useTranslation } from 'react-i18next'
import { AppText } from '../../components/ui'
import { lightHaptic } from '../../components/ui/haptics'
import { palette } from '../../theme'

interface GroupSheetFooterProps {
  canClear: boolean
  resultCount: number
  onClear: () => void
  onShow: () => void
}

const GroupSheetFooter = ({ canClear, resultCount, onClear, onShow }: GroupSheetFooterProps) => {
  const { t } = useTranslation()

  const hasResults = resultCount > 0
  const showLabel = hasResults ? t('browse.showRecipes', { count: resultCount }) : t('browse.noRecipesMatch')
  const clearLabel = t('browse.sheetClear')
  const clearAccessibilityState = useMemo(() => ({ disabled: !canClear }), [canClear])

  const handleClear = useCallback(() => {
    lightHaptic()
    onClear()
  }, [onClear])

  const handleShow = useCallback(() => {
    lightHaptic()
    onShow()
  }, [onShow])

  const getClearStyle = useCallback(
    ({ pressed }: PressableStateCallbackType) => [styles.button, styles.clear, pressed && styles.pressed],
    [],
  )
  const getShowStyle = useCallback(
    ({ pressed }: PressableStateCallbackType) => [
      styles.button,
      styles.show,
      hasResults ? styles.showActive : styles.showEmpty,
      pressed && styles.pressed,
    ],
    [hasResults],
  )

  return (
    <View style={styles.footer}>
      <Pressable
        onPress={handleClear}
        disabled={!canClear}
        style={getClearStyle}
        accessibilityRole="button"
        accessibilityLabel={clearLabel}
        accessibilityState={clearAccessibilityState}
      >
        <AppText variant="rowTitle" tone={canClear ? 'ink' : 'placeholder'}>
          {clearLabel}
        </AppText>
      </Pressable>
      <Pressable onPress={handleShow} style={getShowStyle} accessibilityRole="button" accessibilityLabel={showLabel}>
        <AppText variant="rowTitle" tone={hasResults ? 'onAction' : 'textTertiary'}>
          {showLabel}
        </AppText>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', gap: 10, marginTop: 22 },
  button: { height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  clear: { paddingHorizontal: 20, backgroundColor: palette.control },
  show: { flex: 1 },
  showActive: { backgroundColor: palette.action },
  showEmpty: { backgroundColor: palette.control },
  pressed: { opacity: 0.85 },
})

export default memo(GroupSheetFooter)
