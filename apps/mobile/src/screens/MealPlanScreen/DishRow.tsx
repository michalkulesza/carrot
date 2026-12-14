import { memo, useCallback, useMemo, useRef } from 'react'
import { Pressable, Text, View, type AccessibilityActionEvent } from 'react-native'
import { DraxView, type DraxDragEventData, type DraxRenderHoverContentProps } from 'react-native-drax'
import { useTranslation } from 'react-i18next'
import { isOptimisticEntry } from '@carrot/shared/hooks/useMealPlanMutations'
import type { MealPlanEntry } from '@carrot/shared/types'
import { formatRecipeMeta } from '@carrot/shared/utils/recipeMeta'
import DishThumb from '../../components/DishThumb'
import { DRAG_LIFT_HOVER_STYLE } from '../../components/ui/dragLift'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import type { ContextMenuAnchor } from '../../components/ContextMenu'
import DishDragPreview from './DishDragPreview'
import { styles } from './styles'
import { HOLD_SLOP, LONG_PRESS_MS, type DragPayload } from './useMealPlanDrag'

interface DishRowProps {
  entry: MealPlanEntry
  onPress: (entry: MealPlanEntry) => void
  onMenu: (entry: MealPlanEntry, anchor: ContextMenuAnchor) => void
  onLift: () => void
}

const DishRow = ({ entry, onPress, onMenu, onLift }: DishRowProps) => {
  const { t } = useTranslation()

  const pending = isOptimisticEntry(entry)
  const rowRef = useRef<View>(null)
  // A drag that starts from a long press must not also fire the tap that ends it.
  const suppressPressRef = useRef(false)
  const liftedRef = useRef(false)

  const openMenu = useCallback(() => {
    rowRef.current?.measureInWindow((x, y, width, height) => onMenu(entry, { x, y, width, height }))
  }, [onMenu, entry])
  const handlePress = useCallback(() => {
    if (entry.recipe) onPress(entry)
    else openMenu()
  }, [onPress, openMenu, entry])
  const handlePressIn = useCallback(() => {
    suppressPressRef.current = false
  }, [])
  const handleTap = useCallback(() => {
    if (!suppressPressRef.current) handlePress()
  }, [handlePress])

  // Holding opens the row menu; moving past the slop lifts the row and closes it again.
  const handleDragStart = useCallback(() => {
    suppressPressRef.current = true
    liftedRef.current = false
    openMenu()
  }, [openMenu])
  const handleDrag = useCallback(
    ({ dragTranslation }: DraxDragEventData) => {
      if (liftedRef.current || Math.hypot(dragTranslation.x, dragTranslation.y) < HOLD_SLOP) return

      liftedRef.current = true
      onLift()
    },
    [onLift],
  )
  const payload = useMemo<DragPayload>(() => ({ entryId: entry.id, fromIso: entry.date }), [entry.id, entry.date])
  const renderHoverContent = useCallback(
    ({ dimensions }: DraxRenderHoverContentProps) => (
      <DishDragPreview entry={entry} width={dimensions?.width} height={dimensions?.height} />
    ),
    [entry],
  )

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
  const rowStyle = pending ? styles.dishRowGhost : undefined

  return (
    <View ref={rowRef} collapsable={false}>
      <DraxView
        style={rowStyle}
        draggingStyle={styles.dishRowGhost}
        draggable={!pending}
        longPressDelay={LONG_PRESS_MS}
        payload={payload}
        renderHoverContent={renderHoverContent}
        hoverDraggingStyle={DRAG_LIFT_HOVER_STYLE}
        onDragStart={handleDragStart}
        onDrag={handleDrag}
      >
        <Pressable
          style={styles.dishRow}
          disabled={pending}
          onPressIn={handlePressIn}
          onPress={handleTap}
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
        </Pressable>
      </DraxView>
    </View>
  )
}

export default memo(DishRow)
