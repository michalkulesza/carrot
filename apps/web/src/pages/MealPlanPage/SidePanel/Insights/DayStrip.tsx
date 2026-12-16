import { useTranslation } from 'react-i18next'
import { formatStripDate, type StripCell, type StripDay } from './insightsView'

interface DayStripProps {
  days: readonly StripDay[]
  locale: string
  onSelectDay: (date: string) => void
}

// Each state differs by shape as well as colour: solid, diagonal stripes, hollow outline.
const CELL_CLASS: Record<StripCell, string> = {
  r: 'bg-action',
  q: 'bg-[repeating-linear-gradient(135deg,var(--color-fat)_0_2px,transparent_2px_4px)] ring-1 ring-inset ring-fat',
  n: 'ring-1 ring-inset ring-input-border',
}

const LEGEND: readonly StripCell[] = ['r', 'q', 'n']
const LEGEND_KEY: Record<StripCell, string> = {
  r: 'mealPlan.panel.legend.recipe',
  q: 'mealPlan.panel.legend.quick',
  n: 'mealPlan.panel.legend.nothing',
}

/**
 * Each cell is a button. 30 cells cannot be 24px wide in the 360px panel (about 9px each), so the
 * WCAG 2.5.8 spacing exception does not hold either (neighbours are 12px apart). The cells rely
 * on the "equivalent control" exception instead: every date is also reachable with the week
 * stepper and the day rows, which do the same thing (open that day in the plan).
 */
const DayStrip = ({ days, locale, onSelectDay }: DayStripProps) => {
  const { t } = useTranslation()

  return (
    <div>
      <div
        role="group"
        aria-label={t('mealPlan.panel.stripLabel')}
        className="grid gap-[3px]"
        style={{
          gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`,
        }}
      >
        {days.map(({ kind, date }) => {
          const label = t('mealPlan.panel.stripCell', {
            date: formatStripDate(date, locale),
            state: t(LEGEND_KEY[kind]),
          })

          return (
            <button
              key={date}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => onSelectDay(date)}
              className={`h-6 min-w-0 cursor-pointer rounded-[3px] transition-[filter] hover:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none ${CELL_CLASS[kind]}`}
            />
          )
        })}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-ink-secondary">
        {LEGEND.map((cell) => (
          <li key={cell} className="flex items-center gap-1.5">
            <span
              className={`h-2.5 w-2.5 rounded-[3px] ${CELL_CLASS[cell]}`}
              aria-hidden="true"
            />
            {t(LEGEND_KEY[cell])}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default DayStrip
