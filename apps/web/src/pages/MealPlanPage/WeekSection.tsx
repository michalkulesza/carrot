import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import DayRow from './DayRow'
import type { DishActions } from './dishActions'
import { WEEK_HEAD, WEEK_RANGE, WEEK_SECTION, WEEK_TITLE } from './planStyles'
import { weekLabelKey } from './weekLabel'
import { formatWeekRange, weekDays } from './weekUtils'

interface WeekSectionProps {
  start: string
  /** Weeks from the current one: 0 this, 1 next, -1 last. */
  offset: number
  locale: string
  today: string
  selectedDate: string | null
  focus: { date: string; id: number } | null
  entriesByDate: ReadonlyMap<string, MealPlanEntry[]>
  actions: DishActions
  onOpenPicker: (date: string) => void
  onDropEntry: (entryId: string, date: string) => void
  onDropRecipe: (recipeId: string, date: string) => void
}

const NO_ENTRIES: MealPlanEntry[] = []

const WeekSection = ({
  start,
  offset,
  locale,
  today,
  selectedDate,
  focus,
  entriesByDate,
  actions,
  onOpenPicker,
  onDropEntry,
  onDropRecipe,
}: WeekSectionProps) => {
  const { t } = useTranslation()
  const labelKey = weekLabelKey(offset)
  const range = formatWeekRange(start, locale)

  return (
    <section
      aria-label={labelKey ? t(labelKey) : range}
      className={WEEK_SECTION}
    >
      <div className={WEEK_HEAD}>
        <h2 className={WEEK_TITLE}>{labelKey ? t(labelKey) : range}</h2>
        {labelKey && <span className={WEEK_RANGE}>{range}</span>}
      </div>
      <ul>
        {weekDays(start).map((date) => (
          <DayRow
            key={date}
            date={date}
            locale={locale}
            entries={entriesByDate.get(date) ?? NO_ENTRIES}
            isToday={date === today}
            isSelected={date === selectedDate}
            focusId={focus?.date === date ? focus.id : null}
            actions={actions}
            onOpenPicker={onOpenPicker}
            onDropEntry={onDropEntry}
            onDropRecipe={onDropRecipe}
          />
        ))}
      </ul>
    </section>
  )
}

export default WeekSection
