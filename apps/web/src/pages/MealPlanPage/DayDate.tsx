import { useTranslation } from 'react-i18next'
import { DATE_COLUMN } from './planStyles'
import { dayOfMonth, formatWeekdayShort } from './weekUtils'

interface DayDateProps {
  date: string
  locale: string
  isToday: boolean
}

/** A day row's date column: weekday over day number; today is a filled disc. */
const DayDate = ({ date, locale, isToday }: DayDateProps) => {
  const { t } = useTranslation()

  return (
    <div aria-current={isToday ? 'date' : undefined} className={DATE_COLUMN}>
      <span
        className={`text-label font-extrabold uppercase tracking-caps ${isToday ? 'text-action-ink' : 'text-ink-tertiary'}`}
      >
        {formatWeekdayShort(date, locale)}
      </span>
      {/* Today is a filled disc, not only a colour change, so it reads without colour. */}
      <span
        className={`text-title font-extrabold leading-tight ${
          isToday
            ? 'flex h-8 w-8 items-center justify-center rounded-full bg-action text-action-foreground'
            : 'text-ink'
        }`}
      >
        {dayOfMonth(date)}
      </span>
      {isToday && <span className="sr-only">{t('mealPlan.today')}</span>}
    </div>
  )
}

export default DayDate
