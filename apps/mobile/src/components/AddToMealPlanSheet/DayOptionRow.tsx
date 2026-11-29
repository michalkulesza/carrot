import { memo, useCallback, useEffect, useMemo } from 'react'
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { WeekDay } from '../../features/mealPlan/weeks'
import DayDishList from './DayDishList'
import { buildAccessibilityLabel, getDayTitle, sortCurrentRecipeFirst } from './helpers'
import { useResolvedTone } from '../../hooks/useResolvedTone'
import { styles } from './styles'

const SELECT_TIMING = { duration: 150 }

interface DayOptionRowProps {
  day: WeekDay
  todayIso: string
  locale: string
  selected: boolean
  recipeId: string
  isRecipeAdded: boolean
  onSelect: (iso: string) => void
  onLayout?: (event: LayoutChangeEvent) => void
}

const DayOptionRow = ({
  day,
  todayIso,
  locale,
  selected,
  recipeId,
  isRecipeAdded,
  onSelect,
  onLayout,
}: DayOptionRowProps) => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const selection = useSharedValue(selected ? 1 : 0)
  const borderColor = useResolvedTone('control')
  const selectedBorderColor = useResolvedTone('action')
  const backgroundColor = useResolvedTone('background')
  const selectedBackgroundColor = useResolvedTone('tint')

  const { iso, isToday, isPast, entries } = day

  useEffect(() => {
    selection.value = reduceMotion ? (selected ? 1 : 0) : withTiming(selected ? 1 : 0, SELECT_TIMING)
  }, [selected, reduceMotion, selection])

  const selectionStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(selection.value, [0, 1], [borderColor, selectedBorderColor]),
    backgroundColor: interpolateColor(selection.value, [0, 1], [backgroundColor, selectedBackgroundColor]),
  }))

  const sortedEntries = useMemo(() => sortCurrentRecipeFirst(entries, recipeId), [entries, recipeId])
  const title = getDayTitle(iso, todayIso, locale, t)
  const accessibilityLabel = useMemo(() => buildAccessibilityLabel(iso, todayIso, locale, sortedEntries, t), [
    iso,
    todayIso,
    locale,
    sortedEntries,
    t,
  ])
  const accessibilityState = useMemo(() => ({ checked: selected, disabled: isPast }), [selected, isPast])

  const handlePress = useCallback(() => onSelect(iso), [onSelect, iso])

  const rowStyle = [styles.dayRow, selectionStyle, isPast && styles.dayRowPast]
  const weekdayStyle = [styles.weekday, isToday && styles.dateTextToday]
  const dayNumberStyle = [styles.dayNumber, isToday && styles.dateTextToday]
  const weekdayLabel = isToday ? t('mealPlan.today') : day.weekdayShort

  return (
    <Pressable
      onPress={handlePress}
      onLayout={onLayout}
      disabled={isPast}
      accessibilityRole="radio"
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={rowStyle}>
        <View style={styles.dateColumn}>
          <Text style={weekdayStyle} numberOfLines={1} adjustsFontSizeToFit={isToday} minimumFontScale={0.7}>
            {weekdayLabel}
          </Text>
          <Text style={dayNumberStyle}>{day.dayNumber}</Text>
        </View>
        <View style={styles.dayContent}>
          <Text style={styles.dayTitle}>{title}</Text>
          <DayDishList entries={sortedEntries} recipeId={recipeId} isRecipeAdded={isRecipeAdded} selected={selected} />
        </View>
      </Animated.View>
    </Pressable>
  )
}

export default memo(DayOptionRow)
