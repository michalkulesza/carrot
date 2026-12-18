import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'
import SectionError from '../SectionError'
import SectionHeader from '../SectionHeader'
import SeeAllLink from '../SeeAllLink'
import type { HomeWeek } from '../useHomeWeek'
import DayTile from './DayTile'
import { WEEK_SCROLLER } from './dayTileStyles'
import WeekTilesSkeleton from './WeekTilesSkeleton'

interface WeekCardProps {
  week: HomeWeek
  locale: string
}

const WeekCard = ({ week, locale }: WeekCardProps) => {
  const { t } = useTranslation()
  const { dates, entriesByDate, todayIso } = week
  const headingId = useId()

  const renderTiles = () => {
    if (week.hasError) return <SectionError onRetry={week.retry} />
    if (week.isLoading)
      return (
        <SkeletonRegion className={WEEK_SCROLLER}>
          <WeekTilesSkeleton
            dates={week.datesPending ? null : dates}
            todayIso={todayIso}
            locale={locale}
          />
        </SkeletonRegion>
      )

    return (
      <div className={WEEK_SCROLLER}>
        {dates.map((date) => (
          <DayTile
            key={date}
            date={date}
            entries={entriesByDate.get(date) ?? []}
            isToday={date === todayIso}
            todayIso={todayIso}
            locale={locale}
            weekStartDay={week.weekStartDay}
          />
        ))}
      </div>
    )
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-1 flex-col gap-3"
    >
      <SectionHeader
        id={headingId}
        title={t('mealPlan.thisWeek')}
        aside={<SeeAllLink to="/plan" />}
      />
      {renderTiles()}
    </section>
  )
}

export default WeekCard
