import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMealPlanInsights } from '@carrot/shared/hooks/useMealPlanInsights'
import {
  DEFAULT_INSIGHT_PERIOD,
  type InsightPeriod,
} from '@carrot/shared/types'
import { useHousehold } from '../../../../context/useHousehold'
import SkeletonRegion from '../../../../components/Skeleton/SkeletonRegion'
import BarList from './BarList'
import DayStrip from './DayStrip'
import InsightsError from './InsightsError'
import InsightsSkeleton from './InsightsSkeleton'
import PeriodControl from './PeriodControl'
import SectionLabel from './SectionLabel'
import StatTile from './StatTile'
import { toBarItems, toStripDays } from './insightsView'

interface InsightsPanelProps {
  householdName: string
  onSelectDay: (date: string) => void
}

const InsightsPanel = ({ householdName, onSelectDay }: InsightsPanelProps) => {
  const { t, i18n } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const [period, setPeriod] = useState<InsightPeriod>(DEFAULT_INSIGHT_PERIOD)
  const { insights, todayIso, isPending, error, refetch } = useMealPlanInsights(
    activeHouseholdId ?? null
  )
  const data = insights?.periods[period]
  const strip = data ? toStripDays(data.strip, todayIso) : null
  const isEmpty = data?.days_planned === 0
  const proteinItems = toBarItems(data?.protein ?? [], (slug) =>
    t(`taxonomy.protein.${slug}`, { defaultValue: slug })
  )
  const carbItems = toBarItems(data?.carb ?? [], (slug) =>
    t(`taxonomy.carb.${slug}`, { defaultValue: slug })
  )

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-subtitle font-bold text-ink">
          {t('mealPlan.panel.insightsTitle')}
        </h2>
        <p className="text-xs text-ink-tertiary">
          {t(`mealPlan.panel.insightsSub.${period}`, {
            household: householdName,
          })}
        </p>
      </div>

      <PeriodControl value={period} onChange={setPeriod} />

      {error && !data && <InsightsError onRetry={() => void refetch()} />}
      {isPending && !error && (
        <SkeletonRegion className="flex flex-col gap-4">
          <InsightsSkeleton />
        </SkeletonRegion>
      )}

      {data && (
        <>
          <div className="flex gap-2">
            <StatTile
              value={`${data.days_planned}/${data.days_total}`}
              label={t('mealPlan.panel.stat.daysPlanned')}
            />
            <StatTile
              value={String(data.different_dishes)}
              label={t('mealPlan.panel.stat.differentDishes')}
            />
            <StatTile
              value={String(data.takeaways)}
              label={t('mealPlan.panel.stat.takeaways')}
            />
          </div>

          {isEmpty ? (
            <p className="text-meta text-ink-secondary">
              {t('mealPlan.panel.empty')}
            </p>
          ) : (
            <>
              {strip && (
                <DayStrip
                  days={strip}
                  locale={i18n.language}
                  onSelectDay={onSelectDay}
                />
              )}

              {proteinItems.length > 0 && (
                <section>
                  <SectionLabel>{t('mealPlan.panel.mainProtein')}</SectionLabel>
                  <BarList items={proteinItems} fillClass="bg-action" />
                </section>
              )}

              {carbItems.length > 0 && (
                <section>
                  <SectionLabel>{t('mealPlan.panel.baseLabel')}</SectionLabel>
                  <BarList items={carbItems} fillClass="bg-action-ink" />
                </section>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export default InsightsPanel
