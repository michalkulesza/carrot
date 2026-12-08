import { memo, useCallback, useMemo, useRef } from 'react'
import { Text, View, type AccessibilityActionEvent } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useTranslation } from 'react-i18next'
import { isOptimisticEntry } from '@carrot/shared/hooks/useMealPlanMutations'
import type { MealPlanEntry } from '@carrot/shared/types'
import { formatRecipeMeta } from '@carrot/shared/utils/recipeMeta'
import DishThumb from '../../components/DishThumb'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import type { ContextMenuAnchor } from '../../components/ContextMenu'
import { styles } from './styles'
import { HOLD_SLOP, LONG_PRESS_MS, type DragToMove } from './useDragToMove'

interface DishRowProps {
  entry: MealPlanEntry
  isDragSource: boolean
  createGesture: DragToMove['createGesture']
  onPress: (entry: MealPlanEntry) => void
  onMenu: (entry: MealPlanEntry, anchor: ContextMenuAnchor) => void
}

const DishRow = ({ entry, isDragSource, createGesture, onPress, onMenu }: DishRowProps) => {
  const { t } = useTranslation()

  const pending = isOptimisticEntry(entry)
  const rowRef = useRef<View>(null)
  const openMenu = useCallback(() => {
    rowRef.current?.measureInWindow((x, y, width, height) => onMenu(entry, { x, y, width, height }))
  }, [onMenu, entry])
  const handlePress = useCallback(() => {
    if (entry.recipe) onPress(entry)
    else openMenu()
  }, [onPress, openMenu, entry])
  const gesture = useMemo(() => {
    const pan = createGesture(entry.id, entry.date, openMenu).enabled(!pending)
    const tap = Gesture.Tap()
      .runOnJS(true)
      .enabled(!pending)
      .maxDuration(LONG_PRESS_MS - 1)
      .maxDistance(HOLD_SLOP)
      .onEnd((_e, success) => {
        if (success) handlePress()
      })

    return Gesture.Exclusive(pan, tap)
  }, [createGesture, entry.id, entry.date, openMenu, handlePress, pending])
  const accessibilityActions = useMemo(
    () => [{ name: 'activate' }, { name: 'longpress', label: t('mealPlan.dishOptions') }],
    [t],
  )
  const accessibilityState = useMemo(() => ({ disabled: pending }), [pending])
  const handleAccessibilityAction = useCallback(
    (e: AccessibilityActionEvent) => {
      if (pending) return

      if (e.nativeEvent.actionName === 'activate') handlePress()
      else if (e.nativeEvent.actionName === 'longpress') openMenu()
    },
    [handlePress, openMenu, pending],
  )

  const title = getEntryTitle(entry)
  const meta = entry.recipe ? formatRecipeMeta(entry.recipe, t) : t('mealPlan.quickMeal')
  const rowStyle = [styles.dishRow, (isDragSource || pending) && styles.dishRowGhost]

  return (
    <GestureDetector gesture={gesture}>
      <View
        ref={rowRef}
        collapsable={false}
        style={rowStyle}
        accessible
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={t('mealPlan.dragHint')}
        accessibilityState={accessibilityState}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={handleAccessibilityAction}
      >
        <DishThumb entry={entry} />
        <View style={styles.dishText}>
          <Text style={styles.dishTitle} numberOfLines={2}>
            {title}
          </Text>
          {meta ? <Text style={styles.dishMeta}>{meta}</Text> : null}
        </View>
      </View>
    </GestureDetector>
  )
}

export default memo(DishRow)
