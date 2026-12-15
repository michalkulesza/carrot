import { Spinner } from '@heroui/react'
import type { MealPlanEntry } from '@carrot/shared/types'
import type { DishActions } from './dishActions'
import WeekSection from './WeekSection'
import {
  DAYS_PER_WEEK,
  VISIBLE_WEEKS,
  addDays,
  weeksBetween,
} from './weekUtils'

interface WeekListProps {
  start: string
  currentWeek: string
  locale: string
  today: string
  loading: boolean
  selectedDate: string | null
  focus: { date: string; id: number } | null
  entriesByDate: ReadonlyMap<string, MealPlanEntry[]>
  actions: DishActions
  onOpenPicker: (date: string) => void
  onDropEntry: (entryId: string, date: string) => void
  onDropRecipe: (recipeId: string, date: string) => void
}

/** The selected week and the one after it, as a scrolling card. */
const WeekList = ({
  start,
  currentWeek,
  loading,
  ...section
}: WeekListProps) => (
  <div className="min-w-0 flex-1 overflow-y-auto rounded-t-[20px] bg-surface-raised lg:min-h-0">
    {loading ? (
      <div className="flex justify-center py-16">
        <Spinner size="lg" />
      </div>
    ) : (
      Array.from({ length: VISIBLE_WEEKS }, (_, i) => {
        const weekStart = addDays(start, i * DAYS_PER_WEEK)

        return (
          <WeekSection
            key={weekStart}
            start={weekStart}
            offset={weeksBetween(currentWeek, weekStart)}
            {...section}
          />
        )
      })
    )}
  </div>
)

export default WeekList
