import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import DayRow from './DayRow'
import type { DishActions } from './dishActions'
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
    <section aria-label={labelKey ? t(labelKey) : range} className="px-2 pb-3">
      <div className="flex items-baseline gap-2 px-3 pb-1 pt-3">
        <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-ink-tertiary">
          {labelKey ? t(labelKey) : range}
        </h2>
        {labelKey && (
          <span className="text-[12.5px] text-ink-secondary">{range}</span>
        )}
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
