import { useTranslation } from 'react-i18next'
import DayStripLegend from './DayStripLegend'
import { CELL_CLASS, LEGEND_KEY, STRIP_CELL_HEIGHT } from './insightsStyles'
import { formatStripDate, type StripDay } from './insightsView'

interface DayStripProps {
  days: readonly StripDay[]
  locale: string
  onSelectDay: (date: string) => void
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
        className="grid gap-0.75"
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
              className={`${STRIP_CELL_HEIGHT} min-w-0 cursor-pointer rounded-[3px] transition-[filter] hover:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action motion-reduce:transition-none ${CELL_CLASS[kind]}`}
            />
          )
        })}
      </div>
      <DayStripLegend />
    </div>
  )
}

export default DayStrip
