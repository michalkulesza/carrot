import { useTranslation } from 'react-i18next'
import Skeleton from '../../components/Skeleton'
import SkeletonText from '../../components/Skeleton/SkeletonText'
import DayDate from './DayDate'
import {
  ADD_BUTTON_SIZE,
  CHIP_FRAME,
  DATE_COLUMN,
  ROW_FRAME,
  TODAY_ROW,
  WEEK_HEAD,
  WEEK_RANGE,
  WEEK_SECTION,
  WEEK_TITLE,
} from './planStyles'
import { weekLabelKey } from './weekLabel'
import {
  VISIBLE_WEEKS,
  addDays,
  DAYS_PER_WEEK,
  formatWeekRange,
  weekDays,
} from './weekUtils'

/** Dishes per weekday of a typical week; a 0 is a free day. */
const DISHES_PER_DAY = [1, 1, 0, 2, 1, 0, 1]

interface WeekListSkeletonProps {
  /** First day of the first week, or null while the first weekday is unknown (dates become blocks). */
  start: string | null
  /** Weeks between the current week and the first one shown, or null while that is unknown. */
  firstOffset: number | null
  locale: string
  today: string
}

/** The week sections while the plan loads; known dates are real text, the dishes are placeholders. */
const WeekListSkeleton = ({
  start,
  firstOffset,
  locale,
  today,
}: WeekListSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <>
      {Array.from({ length: VISIBLE_WEEKS }, (_, index) => {
        const weekStart = start && addDays(start, index * DAYS_PER_WEEK)
        const labelKey =
          firstOffset === null ? null : weekLabelKey(firstOffset + index)
        const range = weekStart ? formatWeekRange(weekStart, locale) : null
        const dates: (string | null)[] = weekStart
          ? weekDays(weekStart)
          : DISHES_PER_DAY.map(() => null)
        const title = labelKey ? t(labelKey) : range

        return (
          <div key={weekStart ?? index} className={WEEK_SECTION}>
            <div className={WEEK_HEAD}>
              {title ? (
                <p className={WEEK_TITLE}>{title}</p>
              ) : (
                <SkeletonText className={WEEK_TITLE} width="w-24" />
              )}
              {labelKey &&
                (range ? (
                  <span className={WEEK_RANGE}>{range}</span>
                ) : (
                  <SkeletonText className={WEEK_RANGE} width="w-20" />
                ))}
            </div>
            <div>
              {dates.map((date, day) => {
                const isToday = date !== null && date === today

                return (
                  <div
                    key={date ?? day}
                    className={`${ROW_FRAME} ${isToday ? TODAY_ROW : ''}`}
                  >
                    {date ? (
                      <DayDate date={date} locale={locale} isToday={isToday} />
                    ) : (
                      <div className={DATE_COLUMN}>
                        <SkeletonText
                          className="text-label font-extrabold tracking-caps"
                          width="w-7"
                        />
                        <SkeletonText
                          className="text-title font-extrabold leading-tight"
                          width="w-5"
                        />
                      </div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      {Array.from(
                        { length: DISHES_PER_DAY[day] ?? 0 },
                        (_, dish) => (
                          <div
                            key={dish}
                            className={`${CHIP_FRAME} bg-surface-card`}
                          >
                            <Skeleton className="size-10 shrink-0 rounded-[11px]" />
                            <div className="flex w-32 min-w-0 flex-col">
                              <SkeletonText className="text-sm font-bold" />
                              <SkeletonText className="text-xs" width="w-2/3" />
                            </div>
                          </div>
                        )
                      )}
                    </div>
                    <Skeleton className={ADD_BUTTON_SIZE} />
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}

export default WeekListSkeleton
