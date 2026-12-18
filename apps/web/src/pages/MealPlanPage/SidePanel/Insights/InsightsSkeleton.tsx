import { useTranslation } from 'react-i18next'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import DayStripLegend from './DayStripLegend'
import {
  BAR_LIST,
  BAR_ROW,
  BAR_TRACK,
  SECTION_LABEL_CLASS,
  STRIP_CELL_HEIGHT,
} from './insightsStyles'
import StatTile from './StatTile'

const BAR_ROWS = 4
const STAT_LABELS = [
  'mealPlan.panel.stat.daysPlanned',
  'mealPlan.panel.stat.differentDishes',
  'mealPlan.panel.stat.takeaways',
] as const
const SECTION_LABELS = [
  'mealPlan.panel.mainProtein',
  'mealPlan.panel.baseLabel',
] as const

/** The stats, day strip and bar lists while the insights load; the caller wraps it in a `SkeletonRegion`. */
const InsightsSkeleton = () => {
  const { t } = useTranslation()

  return (
    <>
      <div className="flex gap-2">
        {STAT_LABELS.map((label) => (
          <StatTile
            key={label}
            value={
              <SkeletonText
                className="text-title font-bold leading-tight"
                width="w-10"
              />
            }
            label={t(label)}
          />
        ))}
      </div>
      <div>
        <Skeleton className={`${STRIP_CELL_HEIGHT} rounded-[3px]`} />
        <DayStripLegend />
      </div>
      {SECTION_LABELS.map((label) => (
        <div key={label}>
          <p className={SECTION_LABEL_CLASS}>{t(label)}</p>
          <div className={BAR_LIST}>
            {Array.from({ length: BAR_ROWS }, (_, row) => (
              <div key={row} className={BAR_ROW}>
                <SkeletonText className="text-meta" width="w-16" />
                <Skeleton className={BAR_TRACK} />
                <SkeletonText className="text-xs font-bold" width="w-4" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}

export default InsightsSkeleton
