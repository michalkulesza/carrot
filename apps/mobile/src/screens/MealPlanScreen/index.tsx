import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Modal, Text, View, type ScrollView } from 'react-native'
import { useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router'
import { DraxProvider, DraxScrollView, DraxView } from 'react-native-drax'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { toISODate, toYYYYMM, parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { palette } from '../../theme'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import DayCard from './DayCard'
import DishDrawer from './DishDrawer'
import LoadWeekButton from './LoadWeekButton'
import { styles } from './styles'
import { useDishActions } from './useDishActions'
import { useExportMealPlanPdf } from './useExportMealPlanPdf'
import { useMealPlanHeader } from './useMealPlanHeader'
import { useMealPlanDrag } from './useMealPlanDrag'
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
  const { viewRecipe, buildMoveItem, remove, handleMove } = useDishActions({ weekStartDay, locale })

  const scrollRef = useRef<ScrollView>(null)
  const drag = useMealPlanDrag({
    scrollRef,
    coveredTop: insets.top,
    coveredBottom: insets.bottom,
    onMove: handleMove,
  })

  const { openMenu, closeMenu } = useContextMenu()
  const [menuEntryId, setMenuEntryId] = useState<string | null>(null)
  const clearMenuEntry = useCallback(() => setMenuEntryId(null), [])

  const openEntryMenu = useCallback(
    (entry: MealPlanEntry, anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = [
        ...(entry.recipe
          ? [{ key: 'view', label: t('mealPlan.viewRecipe'), icon: menuIcons.book, onPress: () => viewRecipe(entry) }]
          : []),
        buildMoveItem(entry),
        { key: 'remove', label: t('common.remove'), icon: menuIcons.trash, destructive: true, onPress: () => remove(entry) },
      ]

      setMenuEntryId(entry.id)
      openMenu({ anchor, ...ROW_MENU, items, accessibilityLabel: getEntryTitle(entry), onClose: clearMenuEntry })
    },
    [t, viewRecipe, buildMoveItem, remove, openMenu, clearMenuEntry],
  )

  useEffect(() => {
    if (menuEntryId && !isFocused) closeMenu()
  }, [menuEntryId, isFocused, closeMenu])

  useEffect(() => {
    if (menuEntryId && !allDays.some((day) => day.entries.some((entry) => entry.id === menuEntryId))) closeMenu()
  }, [menuEntryId, allDays, closeMenu])

  const { handleDaysLayout, handleDayLayout, handleScrollLayout, handleContentSizeChange, scrollToToday, releasePin } =
    useScrollToToday({
      scrollRef,
      ready: !isLoading,
      todayIso,
      coveredTop: insets.top,
      coveredBottom: insets.bottom,
      onViewportLayout: drag.handleScrollViewportLayout,
      onContentSizeChange: drag.handleContentSizeChange,
    })
  useScrollToTodayOnTabPress(scrollToToday)

  const handleScrollBeginDrag = useCallback(() => {
    releasePin()
    closeMenu()
  }, [releasePin, closeMenu])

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
    <View style={styles.container}>
      <DraxProvider onDragStart={drag.handleDragStart} onDragEnd={drag.handleDragEnd}>
        <DraxView style={styles.scroll} {...drag.monitorProps}>
          <DraxScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={scrollContentStyle}
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
            scrollEnabled={!drag.scrollLocked}
            scrollEventThrottle={16}
            // Drax's own jumpy auto-scroll is switched off; the shared smooth one runs from the monitor above.
            autoScrollBackThreshold={-1}
            autoScrollForwardThreshold={2}
            onScroll={drag.handleScroll}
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
                      onAdd={setDishDrawerDate}
                      onDishPress={viewRecipe}
                      onDishMenu={openEntryMenu}
                      onDishLift={closeMenu}
                      onDrop={drag.handleDrop}
                      onDragEnter={drag.handleDragEnter}
                      onDayLayout={handleDayLayout}
                    />
                  ))}
                </Fragment>
              ))}
              <LoadWeekButton label={t('mealPlan.showNextWeek')} direction="down" onPress={handleLoadNextWeek} />
            </View>
          </DraxScrollView>
        </DraxView>
      </DraxProvider>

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
