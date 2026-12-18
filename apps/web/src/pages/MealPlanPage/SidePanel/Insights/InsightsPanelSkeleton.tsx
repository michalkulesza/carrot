import { useTranslation } from 'react-i18next'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import { DEFAULT_INSIGHT_PERIOD, INSIGHT_PERIODS } from '@carrot/shared/types'
import InsightsSkeleton from './InsightsSkeleton'

/** The whole insights panel for the page placeholder: real title and period labels, the rest blocks. */
const InsightsPanelSkeleton = () => {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-subtitle font-bold text-ink">
          {t('mealPlan.panel.insightsTitle')}
        </p>
        <SkeletonText className="text-xs" width="w-40" />
      </div>
      <div className="flex rounded-[11px] bg-control p-0.75">
        {INSIGHT_PERIODS.map((period) => (
          <span
            key={period}
            className={`flex h-8 flex-1 items-center justify-center rounded-lg text-xs font-bold ${
              period === DEFAULT_INSIGHT_PERIOD
                ? 'bg-menu-segment text-ink shadow-segment'
                : 'text-ink-secondary'
            }`}
          >
            {t(`mealPlan.panel.period.${period}`)}
          </span>
        ))}
      </div>
      <InsightsSkeleton />
    </div>
  )
}

export default InsightsPanelSkeleton
