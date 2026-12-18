import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import { formatDayShort } from '../helpers'
import { HAIRLINE } from '../styles'
import {
  TILE_ART,
  TILE_FRAME,
  TILE_LABEL,
  TILE_OUTER,
  TODAY_RING,
} from './dayTileStyles'

const DAYS_PER_WEEK = 7

interface WeekTilesSkeletonProps {
  /** The week's dates, or null while the first weekday is unknown (labels become blocks, no today). */
  dates: readonly string[] | null
  todayIso: string
  locale: string
}

/** The week strip's day tiles while the plan loads; known days get real labels. */
const WeekTilesSkeleton = ({
  dates,
  todayIso,
  locale,
}: WeekTilesSkeletonProps) => (
  <>
    {Array.from({ length: DAYS_PER_WEEK }, (_, index) => {
      const date = dates?.[index] ?? null
      const isToday = date !== null && date === todayIso

      return (
        <div key={date ?? index} className={TILE_OUTER}>
          <div
            className={`${TILE_FRAME} ${
              isToday
                ? `bg-action-tint ${TODAY_RING}`
                : `bg-surface-raised ${HAIRLINE}`
            }`}
          >
            {date ? (
              <span
                className={`${TILE_LABEL} ${
                  isToday ? 'text-action-ink' : 'text-ink-secondary'
                }`}
              >
                {formatDayShort(date, locale)}
              </span>
            ) : (
              <SkeletonText className={TILE_LABEL} width="w-3/4" />
            )}
            <Skeleton className={TILE_ART} />
            <SkeletonText className="text-xs font-bold" width="w-2/3" />
          </div>
        </div>
      )
    })}
  </>
)

export default WeekTilesSkeleton
