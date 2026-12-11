import { useTranslation } from 'react-i18next'
import type { StripCell } from './placeholderInsights'

interface DayStripProps {
  cells: readonly StripCell[]
}

const CELL_CLASS: Record<StripCell, string> = {
  r: 'bg-action',
  q: 'bg-action-tint',
  n: 'bg-control',
}

const LEGEND: readonly StripCell[] = ['r', 'q', 'n']
const LEGEND_KEY: Record<StripCell, string> = {
  r: 'mealPlan.panel.legend.recipe',
  q: 'mealPlan.panel.legend.quick',
  n: 'mealPlan.panel.legend.nothing',
}

const DayStrip = ({ cells }: DayStripProps) => {
  const { t } = useTranslation()

  return (
    <div>
      <div
        className="grid gap-[3px]"
        style={{
          gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))`,
        }}
        aria-hidden="true"
      >
        {cells.map((cell, index) => (
          <span
            key={index}
            className={`h-6 rounded-[3px] ${CELL_CLASS[cell]}`}
          />
        ))}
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
