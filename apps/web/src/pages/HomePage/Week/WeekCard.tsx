import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import SectionError from '../SectionError'
import SectionHeader from '../SectionHeader'
import SeeAllLink from '../SeeAllLink'
import { SKELETON } from '../styles'
import type { HomeWeek } from '../useHomeWeek'
import DayTile from './DayTile'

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
        <div
          role="status"
          aria-label={t('common.loading')}
          className="flex flex-1 gap-2"
        >
          {dates.map((date) => (
            <div key={date} className={`h-33 min-w-21 flex-1 ${SKELETON}`} />
          ))}
        </div>
      )

    return (
      <div className="-m-1 flex flex-1 gap-2 overflow-x-auto p-1">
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
