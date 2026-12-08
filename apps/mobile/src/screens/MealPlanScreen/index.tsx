import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Text, View } from 'react-native'
import { useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, { useAnimatedRef } from 'react-native-reanimated'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { toISODate, toYYYYMM, parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import { ContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { palette } from '../../theme'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import DayCard from './DayCard'
import DishDrawer from './DishDrawer'
import DragPreview from './DragPreview'
import LoadWeekButton from './LoadWeekButton'
import { styles } from './styles'
import { useDishActions } from './useDishActions'
import { useDragToMove } from './useDragToMove'
import { useExportMealPlanPdf } from './useExportMealPlanPdf'
import { useMealPlanHeader } from './useMealPlanHeader'
import { useTabScreenInsets } from '../../hooks/useTabScreenInsets'
import { getEntryTitle } from '../../features/mealPlan/weeks'
import { useMealPlanWeeks } from '../../features/mealPlan/useMealPlanWeeks'
import { useScrollToToday } from './useScrollToToday'
import { useScrollToTodayOnTabPress } from './useScrollToTodayOnTabPress'

const DEFAULT_WEEK_START_DAY = 1
const NO_ENTRIES: MealPlanEntry[] = []
const SCROLL_BOTTOM_GAP = 16

const MealPlanScreen = () => {
  const { t, i18n } = useTranslation()
  const navigation = useNavigation()
  const isFocused = useIsFocused()
  const insets = useTabScreenInsets()
  const { focusToday, planToday } = useLocalSearchParams<{ focusToday?: string; planToday?: string }>()
  const { preferences } = usePreferences()

  const locale = i18n.language
  const weekStartDay = preferences?.week_start_day ?? DEFAULT_WEEK_START_DAY

  const todayIso = useMemo(() => toISODate(new Date()), [isFocused])

  const { weeks, currentWeekStartIso, entriesByDate, isLoading, loadPreviousWeek, loadNextWeek, resetWeeks } =
    useMealPlanWeeks({ todayIso, weekStartDay, locale })
  const { showSpinner } = useScreenLoading(isLoading)

  const allDays = useMemo(() => weeks.flatMap((week) => week.days), [weeks])

  const { exporting, handleExportPdf } = useExportMealPlanPdf(toYYYYMM(parseISODateLocal(currentWeekStartIso)))
  useMealPlanHeader({ navigation, exporting, onExportPdf: handleExportPdf })

  const [dishDrawerDate, setDishDrawerDate] = useState<string | null>(null)
  const dishDrawerEntries = (dishDrawerDate ? entriesByDate.get(dishDrawerDate) : undefined) ?? NO_ENTRIES
  const closeDishDrawer = useCallback(() => setDishDrawerDate(null), [])
  const { viewRecipe, moveTo, remove, handleMove } = useDishActions({ weekStartDay, locale })

  const scrollRef = useAnimatedRef<Animated.ScrollView>()
  const drag = useDragToMove({
    scrollRef,
    coveredTop: insets.top,
    coveredBottom: insets.bottom,
    onDrop: handleMove,
  })
  const { handleDaysLayout: handleDragDaysLayout, pruneDayLayouts } = drag

  const [menu, setMenu] = useState<{ entry: MealPlanEntry; anchor: ContextMenuAnchor } | null>(null)
  const draggingRef = useRef(false)
  const closeMenu = useCallback(() => setMenu(null), [])
  const openMenu = useCallback((entry: MealPlanEntry, anchor: ContextMenuAnchor) => {
    if (!draggingRef.current) setMenu({ entry, anchor })
  }, [])

  useEffect(() => {
    draggingRef.current = !!drag.dragging
    if (!isFocused || drag.dragging) setMenu(null)
  }, [isFocused, drag.dragging])

  useEffect(() => {
    if (menu && !allDays.some((day) => day.entries.some((entry) => entry.id === menu.entry.id))) setMenu(null)
  }, [menu, allDays])

  const menuItems = useMemo<ContextMenuItem[]>(() => {
    if (!menu) return []

    const { entry } = menu

    return [
      ...(entry.recipe
        ? [{ key: 'view', label: t('mealPlan.viewRecipe'), icon: 'book' as const, onPress: () => viewRecipe(entry) }]
        : []),
      { key: 'move', label: t('mealPlan.moveTo'), icon: 'calendar', onPress: () => moveTo(entry) },
      { key: 'remove', label: t('common.remove'), icon: 'trash', destructive: true, onPress: () => remove(entry) },
    ]
  }, [menu, t, viewRecipe, moveTo, remove])

  const draggingEntry = useMemo(() => {
    if (!drag.dragging) return null

    return allDays.flatMap((day) => day.entries).find((entry) => entry.id === drag.dragging?.entryId) ?? null
  }, [allDays, drag.dragging])

  const highlightedIso = drag.hoverIso && drag.hoverIso !== drag.dragging?.fromIso ? drag.hoverIso : null

  const { handleDaysLayout, handleDayLayout, handleScrollLayout, handleContentSizeChange, scrollToToday, releasePin } =
    useScrollToToday({
      scrollRef,
      ready: !isLoading,
      todayIso,
      coveredTop: insets.top,
      coveredBottom: insets.bottom,
      onDaysLayout: handleDragDaysLayout,
      onDayLayout: drag.registerDayLayout,
      onContentSizeChange: drag.handleContentSizeChange,
    })
  useScrollToTodayOnTabPress(scrollToToday)

  const handleScrollBeginDrag = useCallback(() => {
    releasePin()
    closeMenu()
  }, [releasePin, closeMenu])

  useEffect(() => {
    pruneDayLayouts(allDays.map((day) => day.iso))
  }, [allDays, pruneDayLayouts])

  const handleLoadPreviousWeek = useCallback(() => {
    releasePin()
    loadPreviousWeek()
  }, [releasePin, loadPreviousWeek])

  const handleLoadNextWeek = useCallback(() => {
    releasePin()
    loadNextWeek()
  }, [releasePin, loadNextWeek])

  useEffect(() => {
    if (!focusToday) return

    resetWeeks()
    scrollToToday()
  }, [focusToday, resetWeeks, scrollToToday])

  const handledPlanTodayRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!planToday || !isFocused || handledPlanTodayRef.current === planToday) return

    handledPlanTodayRef.current = planToday
    scrollToToday()
    setDishDrawerDate(todayIso)
  }, [planToday, isFocused, todayIso, scrollToToday])

  const loadingOverlayStyle = useMemo(() => [styles.loadingOverlay, { top: insets.top + 12 }], [insets.top])
  const scrollContentStyle = useMemo(
    () => ({ paddingTop: insets.top, paddingBottom: insets.bottom + SCROLL_BOTTOM_GAP }),
    [insets.top, insets.bottom],
  )

  return (
    <View ref={drag.containerRef} style={styles.container} collapsable={false} onLayout={drag.handleContainerLayout}>
      <GestureDetector gesture={drag.scrollGesture}>
        <Animated.ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={scrollContentStyle}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={drag.scrollHandler}
          onLayout={handleScrollLayout}
          onScrollBeginDrag={handleScrollBeginDrag}
          onContentSizeChange={handleContentSizeChange}
        >
          <View style={styles.days} onLayout={handleDaysLayout}>
            <LoadWeekButton label={t('mealPlan.showPreviousWeek')} direction="up" onPress={handleLoadPreviousWeek} />
            {weeks.map((week) => (
              <Fragment key={week.startIso}>
                <Text style={styles.weekHeader} accessibilityRole="header">
                  {week.label}
                </Text>
                {week.days.map((day) => (
                  <DayCard
                    key={day.iso}
                    day={day}
                    isDropTarget={day.iso === highlightedIso}
                    draggingEntryId={drag.dragging?.entryId ?? null}
                    createGesture={drag.createGesture}
                    onAdd={setDishDrawerDate}
                    onDishPress={viewRecipe}
                    onDishMenu={openMenu}
                    onDayLayout={handleDayLayout}
                  />
                ))}
              </Fragment>
            ))}
            <LoadWeekButton label={t('mealPlan.showNextWeek')} direction="down" onPress={handleLoadNextWeek} />
          </View>
        </Animated.ScrollView>
      </GestureDetector>
      <DragPreview entry={draggingEntry} animatedStyle={drag.previewStyle} />
      <ContextMenu
        anchor={menu?.anchor ?? null}
        items={menuItems}
        onClose={closeMenu}
        accessibilityLabel={menu ? getEntryTitle(menu.entry) : undefined}
        insetTop={insets.top}
        insetBottom={insets.bottom}
      />

      {showSpinner && (
        <View style={loadingOverlayStyle} pointerEvents="none">
          <ActivityIndicator size="small" color={palette.action} />
        </View>
      )}

      <Modal visible={exporting} transparent animationType="none" statusBarTranslucent>
        <View style={styles.exportOverlay}>
          <ActivityIndicator size="large" color={palette.action} />
        </View>
      </Modal>

      <DishDrawer dateIso={dishDrawerDate} existingEntries={dishDrawerEntries} onClose={closeDishDrawer} />
    </View>
  )
}

export default MealPlanScreen
