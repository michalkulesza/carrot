import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Platform, Pressable, Switch, Text, View } from 'react-native'
import { type BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet'
import { SymbolView } from 'expo-symbols'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useAnnounce } from '../../hooks/useAnnounce'
import { AppSheet } from '../../components/ui/sheet'
import { palette, sheetMinHeight } from '../../theme'
import { createUnitTranslator, splitIngredient } from './helpers'
import { styles } from './styles'
import { getAllergenNames, getUniqueGroupNames, type SwapPlan } from './swapHelpers'

const MIN_BOTTOM_PADDING = 34
const ARROW_SIZE = 18
const DISMISS_FALLBACK_MS = 600
const SWITCH_TRACK = { true: palette.action }

interface IngredientSwapSheetProps {
  plan: SwapPlan | null
  onConfirm: (everywhere: boolean) => void
  onDismiss: () => void
  onRetry: () => void
}

interface SwapCompareProps {
  content: {
    status: SwapPlan['status']
    oldLine: string
    newLine: string
    note: string
  }
}

const getSwapAnnouncement = (t: TFunction, content: { status: SwapPlan['status']; oldLine: string; newLine: string }) => {
  if (content.status === 'ready') return t('recipes.swapAnnounceReady', { old: content.oldLine, new: content.newLine })
  if (content.status === 'none') return t('recipes.swapNone')
  if (content.status === 'error') return t('recipes.swapError')

  return null
}

const SwapCompare = ({ content }: SwapCompareProps) => {
  const { t } = useTranslation()

  if (content.status === 'loading') {
    return (
      <View style={styles.swapCompare} accessibilityLiveRegion="polite">
        <Text style={styles.swapCompareOld}>{content.oldLine}</Text>
        <View style={styles.swapCompareNewRow}>
          <ActivityIndicator color={palette.actionText} />
          <Text style={styles.swapCompareNote}>{t('recipes.swapLoading')}</Text>
        </View>
      </View>
    )
  }

  if (content.status !== 'ready') {
    const messageKey = content.status === 'none' ? 'recipes.swapNone' : 'recipes.swapError'

    return (
      <View style={styles.swapCompare} accessibilityLiveRegion="polite">
        <Text style={styles.swapCompareOld}>{content.oldLine}</Text>
        <Text style={styles.swapCompareNote}>{t(messageKey)}</Text>
      </View>
    )
  }

  return (
    <View style={styles.swapCompare}>
      <Text style={styles.swapCompareOld}>{content.oldLine}</Text>
      <View style={styles.swapCompareNewRow}>
        <SymbolView name="arrow.right" size={ARROW_SIZE} weight="bold" tintColor={palette.actionText} />
        <Text style={styles.swapCompareNew}>{content.newLine}</Text>
      </View>
      <Text style={styles.swapCompareNote}>{content.note}</Text>
    </View>
  )
}

const IngredientSwapSheet = ({ plan, onConfirm, onDismiss, onRetry }: IngredientSwapSheetProps) => {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const sheetRef = useRef<BottomSheetModal>(null)
  const lastPlanRef = useRef<SwapPlan | null>(null)
  const [everywhere, setEverywhere] = useState(true)

  if (plan) lastPlanRef.current = plan
  const shown = plan ?? lastPlanRef.current
  const visible = plan !== null

  const visibleRef = useRef(visible)
  const presentedRef = useRef(false)
  const dismissingRef = useRef(false)
  const dismissTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  visibleRef.current = visible

  const present = useCallback(() => {
    presentedRef.current = true
    setEverywhere(true)
    sheetRef.current?.present()
  }, [])

  const clearDismissTimeout = useCallback(() => {
    if (dismissTimeoutRef.current === null) return

    clearTimeout(dismissTimeoutRef.current)
    dismissTimeoutRef.current = null
  }, [])

  const handleDismissTimeout = useCallback(() => {
    dismissTimeoutRef.current = null
    presentedRef.current = false
    dismissingRef.current = false
    if (visibleRef.current) present()
  }, [present])

  useEffect(() => clearDismissTimeout, [clearDismissTimeout])

  // The modal ignores present() mid-dismiss and its onDismiss fires late, so opens wait for the close to finish.
  useEffect(() => {
    if (visible) {
      if (!presentedRef.current && !dismissingRef.current) present()
      return
    }
    if (presentedRef.current && !dismissingRef.current) {
      dismissingRef.current = true
      sheetRef.current?.dismiss()
      dismissTimeoutRef.current = setTimeout(handleDismissTimeout, DISMISS_FALLBACK_MS)
    }
  }, [visible, present, handleDismissTimeout])

  const handleSheetDismiss = useCallback(() => {
    clearDismissTimeout()
    presentedRef.current = false
    const closedByParent = dismissingRef.current
    dismissingRef.current = false

    if (!closedByParent) {
      onDismiss()
      return
    }
    if (visibleRef.current) present()
  }, [onDismiss, present, clearDismissTimeout])

  const bodyStyle = useMemo(
    () => [styles.swapSheetBody, { paddingBottom: Math.max(insets.bottom, MIN_BOTTOM_PADDING), minHeight: sheetMinHeight }],
    [insets.bottom],
  )

  const handleConfirm = useCallback(() => onConfirm(everywhere), [onConfirm, everywhere])

  const content = useMemo(() => {
    if (!shown) return null

    const translateUnit = createUnitTranslator(t)
    const oldParts = splitIngredient(shown.target.oldIngredient, translateUnit)
    const newParts = splitIngredient(shown.target.newIngredient, translateUnit)
    const allergenName = getAllergenNames(t, shown.allergens)
    const quantity = newParts.quantity || oldParts.quantity
    const placeCount = shown.others.length + 1
    const groupNames = getUniqueGroupNames([shown.target, ...shown.others], t('recipes.sectionIngredients'))
    const everywhereAvailable = shown.others.length > 0 && shown.status === 'ready'
    const confirmable = shown.status === 'ready' && !shown.pending

    return {
      status: shown.status,
      confirmable,
      title: t('recipes.swapSheetTitle', { allergen: allergenName }),
      oldLine: [oldParts.quantity, oldParts.name].filter(Boolean).join(' '),
      newLine: [quantity, newParts.name].filter(Boolean).join(' '),
      note: t('recipes.swapFreeNote', { allergen: allergenName }),
      everywhereAvailable,
      everywhereSubtitle: t('recipes.swapEverywherePlaces', { count: placeCount, groups: groupNames.join(' + ') }),
      confirmLabel: t('recipes.swapConfirm'),
    }
  }, [shown, t])

  const announcement = visible && content ? getSwapAnnouncement(t, content) : null
  useAnnounce(Platform.OS === 'ios' ? announcement : null)

  const confirmable = content?.confirmable ?? false
  const confirmStyle = useMemo(
    () => [styles.swapButton, styles.swapConfirm, !confirmable && styles.swapConfirmDisabled],
    [confirmable],
  )
  const confirmAccessibilityState = useMemo(() => ({ disabled: !confirmable }), [confirmable])

  return (
    <AppSheet
      ref={sheetRef}
      onDismiss={handleSheetDismiss}
    >
      <BottomSheetView style={bodyStyle}>
        {content ? (
          <>
            <Text style={styles.swapSheetTitle} accessibilityRole="header">
              {content.title}
            </Text>
            <SwapCompare content={content} />
            {content.status === 'error' ? (
              <Pressable
                style={styles.swapRetry}
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel={t('recipes.swapRetry')}
              >
                <Text style={styles.swapRetryText}>{t('recipes.swapRetry')}</Text>
              </Pressable>
            ) : null}
            {content.everywhereAvailable ? (
              <View style={styles.swapEverywhereRow}>
                <View style={styles.swapEverywhereTexts}>
                  <Text style={styles.swapEverywhereTitle}>{t('recipes.swapEverywhere')}</Text>
                  <Text style={styles.swapEverywhereSubtitle}>{content.everywhereSubtitle}</Text>
                </View>
                <Switch
                  value={everywhere}
                  onValueChange={setEverywhere}
                  trackColor={SWITCH_TRACK}
                  accessibilityLabel={t('recipes.swapEverywhere')}
                />
              </View>
            ) : null}
            <View style={styles.swapButtons}>
              <Pressable
                style={[styles.swapButton, styles.swapKeep]}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={t('recipes.swapKeep')}
              >
                <Text style={styles.swapKeepText}>{t('recipes.swapKeep')}</Text>
              </Pressable>
              <Pressable
                style={confirmStyle}
                onPress={handleConfirm}
                disabled={!content.confirmable}
                accessibilityRole="button"
                accessibilityLabel={content.confirmLabel}
                accessibilityState={confirmAccessibilityState}
              >
                <Text style={styles.swapConfirmText} numberOfLines={2}>
                  {content.confirmLabel}
                </Text>
              </Pressable>
            </View>
          </>
        ) : null}
      </BottomSheetView>
    </AppSheet>
  )
}

export default IngredientSwapSheet
