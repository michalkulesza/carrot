import { Fragment, memo } from 'react'
import { BottomSheetScrollView } from '@gorhom/bottom-sheet'
import { useTranslation } from 'react-i18next'
import type { MealPlanWeek } from '../../features/mealPlan/useMealPlanWeeks'
import { Button } from '../ui'
import DayOptionRow from './DayOptionRow'
import WeekSectionHeader from './WeekSectionHeader'
import { styles } from './styles'
import { useCenterOnToday } from './useCenterOnToday'

interface DayListScrollProps {
  weeks: MealPlanWeek[]
  todayIso: string
  selectedIso: string
  locale: string
  recipeId: string
  addedDates: ReadonlySet<string>
  onSelectDay: (iso: string) => void
  onShowNextWeek: () => void
  onReady: () => void
}

const DayListScroll = ({
  weeks,
  todayIso,
  selectedIso,
  locale,
  recipeId,
  addedDates,
  onSelectDay,
  onShowNextWeek,
  onReady,
}: DayListScrollProps) => {
  const { t } = useTranslation()
  const {
    scrollRef,
    handleViewportLayout,
    handleContentSizeChange,
    handleTodayLayout,
    handleScroll,
    handleScrollBeginDrag,
  } = useCenterOnToday(onReady)

  return (
    <BottomSheetScrollView
    scrollsToTop={false}
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      onLayout={handleViewportLayout}
      onContentSizeChange={handleContentSizeChange}
      onScroll={handleScroll}
      onScrollBeginDrag={handleScrollBeginDrag}
      accessibilityRole="radiogroup"
    >
      {weeks.map((week, weekIndex) => (
        <Fragment key={week.startIso}>
          <WeekSectionHeader
            label={week.label}
            startIso={week.startIso}
            locale={locale}
            isCurrent={week.isCurrent}
            isFirst={weekIndex === 0}
          />
          {week.days.map((day) => (
            <DayOptionRow
              key={day.iso}
              day={day}
              todayIso={todayIso}
              locale={locale}
              selected={day.iso === selectedIso}
              recipeId={recipeId}
              isRecipeAdded={addedDates.has(day.iso)}
              onSelect={onSelectDay}
              onLayout={day.isToday ? handleTodayLayout : undefined}
            />
          ))}
        </Fragment>
      ))}
      <Button variant="text" size="lg" label={t('mealPlan.showNextWeek')} onPress={onShowNextWeek} fullWidth />
    </BottomSheetScrollView>
  )
}

export default memo(DayListScroll)
