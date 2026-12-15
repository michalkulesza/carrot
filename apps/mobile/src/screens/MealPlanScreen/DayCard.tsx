import { memo, useCallback, useMemo } from 'react'
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native'
import { DraxView, DraxSnapbackTargetPreset, type DraxDragWithReceiverEventData } from 'react-native-drax'
import { SymbolView } from 'expo-symbols'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { palette } from '../../theme'
import { lightHaptic } from '../../components/ui/haptics'
import type { ContextMenuAnchor } from '../../components/ContextMenu'
import DishRow from './DishRow'
import type { WeekDay } from '../../features/mealPlan/weeks'
import { styles } from './styles'
import type { DragPayload } from './useMealPlanDrag'

interface DayCardProps {
  day: WeekDay
  onAdd: (iso: string) => void
  onDishPress: (entry: MealPlanEntry) => void
  onDishMenu: (entry: MealPlanEntry, anchor: ContextMenuAnchor) => void
  onDishLift: () => void
  onDrop: (entryId: string, toIso: string, pointerY: number) => boolean
  onDragEnter: () => void
  onDayLayout: (iso: string, top: number, height: number) => void
}

const DayCard = ({ day, onAdd, onDishPress, onDishMenu, onDishLift, onDrop, onDragEnter, onDayLayout }: DayCardProps) => {
  const { t } = useTranslation()

  const { iso, entries, isToday, isPast } = day
  const hasEntries = entries.length > 0

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => onDayLayout(iso, e.nativeEvent.layout.y, e.nativeEvent.layout.height),
    [onDayLayout, iso],
  )

  const handleAdd = useCallback(() => {
    lightHaptic()
    onAdd(iso)
  }, [onAdd, iso])

  // The day an entry already sits on is not a target, so it never highlights.
  const acceptsDrag = useCallback((payload: unknown) => (payload as DragPayload).fromIso !== iso, [iso])
  const handleDrop = useCallback(
    ({ dragged, dragAbsolutePosition }: DraxDragWithReceiverEventData) => {
      const { entryId } = dragged.payload as DragPayload
      return onDrop(entryId, iso, dragAbsolutePosition.y) ? DraxSnapbackTargetPreset.None : undefined
    },
    [onDrop, iso],
  )

  const cardStyle = useMemo(() => [
    styles.dayCard,
    isToday && styles.dayCardToday,
    isPast && styles.dayCardPast,
  ], [isToday, isPast])
  const weekdayStyle = [styles.weekday, isToday && styles.dateTextToday]
  const dayNumberStyle = [styles.dayNumber, isToday && styles.dateTextToday]

  return (
    <View onLayout={handleLayout}>
      <DraxView
        style={cardStyle}
        receptive
        acceptsDrag={acceptsDrag}
        receivingStyle={styles.dayCardDropTarget}
        onReceiveDragEnter={onDragEnter}
        onReceiveDragDrop={handleDrop}
        >
        <View style={styles.dateColumn}>
          <Text style={weekdayStyle}>{day.weekdayShort}</Text>
          <Text style={dayNumberStyle}>{day.dayNumber}</Text>
        </View>
        <View style={styles.dishes}>
          {entries.map((entry) => (
            <DishRow
              key={entry.id}
              entry={entry}
              onPress={onDishPress}
              onMenu={onDishMenu}
              onLift={onDishLift}
            />
          ))}
          {hasEntries ? (
            <Pressable
              style={styles.addMoreButton}
              onPress={handleAdd}
              accessibilityRole="button"
              accessibilityLabel={t('mealPlan.addAnotherDish', { day: day.weekdayLong })}
            >
              <SymbolView name="plus" size={14} weight="semibold" tintColor={palette.actionText} />
              <Text style={styles.addMoreLabel}>{t('common.add')}</Text>
            </Pressable>
          ) : (
            <Pressable
              style={styles.addDishButton}
              onPress={handleAdd}
              accessibilityRole="button"
              accessibilityLabel={t('mealPlan.addDishTo', { day: day.weekdayLong })}
            >
              <SymbolView name="plus" size={16} weight="semibold" tintColor={palette.actionText} />
              <Text style={styles.addDishLabel}>{t('mealPlan.addDish')}</Text>
            </Pressable>
          )}
        </View>
      </DraxView>
    </View>
  )
}

export default memo(DayCard)
