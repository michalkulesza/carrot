import { useTranslation } from 'react-i18next'
import { INSIGHT_PERIODS, type InsightPeriod } from './placeholderInsights'

interface PeriodControlProps {
  value: InsightPeriod
  onChange: (period: InsightPeriod) => void
}

const PeriodControl = ({ value, onChange }: PeriodControlProps) => {
  const { t } = useTranslation()

  return (
    <div
      role="group"
      aria-label={t('mealPlan.panel.periodLabel')}
      className="flex rounded-[11px] bg-control p-[3px]"
    >
      {INSIGHT_PERIODS.map((period) => {
        const active = period === value

        return (
          <button
            key={period}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(period)}
            className={`h-8 flex-1 rounded-lg text-[12.5px] font-bold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action ${
              active
                ? 'bg-menu-segment text-menu-segment-ink shadow-segment'
                : 'text-ink-secondary hover:bg-control-hover hover:text-ink'
            }`}
          >
            {t(`mealPlan.panel.period.${period}`)}
          </button>
        )
      })}
    </div>
  )
}

export default PeriodControl
