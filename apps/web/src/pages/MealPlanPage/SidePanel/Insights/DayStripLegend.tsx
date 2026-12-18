import { useTranslation } from 'react-i18next'
import { CELL_CLASS, LEGEND, LEGEND_KEY, LEGEND_LIST } from './insightsStyles'

/** The three cell states under the day strip. */
const DayStripLegend = () => {
  const { t } = useTranslation()

  return (
    <ul className={LEGEND_LIST}>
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
  )
}

export default DayStripLegend
