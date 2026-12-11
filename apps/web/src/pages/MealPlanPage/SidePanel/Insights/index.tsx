import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMealPlanInsights } from '@carrot/shared/hooks/useMealPlanInsights'
import {
  DEFAULT_INSIGHT_PERIOD,
  type InsightPeriod,
} from '@carrot/shared/types'
import { useHousehold } from '../../../../context/HouseholdContext'
import { useRouteNavigation } from '../../../../routing/RouteNavigationContext'
import BarList from './BarList'
import DayStrip from './DayStrip'
import InsightsError from './InsightsError'
import InsightsSkeleton from './InsightsSkeleton'
import PeriodControl from './PeriodControl'
import SectionLabel from './SectionLabel'
import StatTile from './StatTile'
import TipCard from './TipCard'
import { parseStrip, toBarItems } from './insightsView'

interface InsightsPanelProps {
  householdName: string
}

const InsightsPanel = ({ householdName }: InsightsPanelProps) => {
  const { t } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const { openRecipe } = useRouteNavigation()
  const [period, setPeriod] = useState<InsightPeriod>(DEFAULT_INSIGHT_PERIOD)
  const { insights, isPending, error, refetch } = useMealPlanInsights(
    activeHouseholdId ?? null
  )
  const data = insights?.periods[period]
  const strip = data ? parseStrip(data.strip) : null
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
        <h2 className="text-[17px] font-bold text-ink">
          {t('mealPlan.panel.insightsTitle')}
        </h2>
        <p className="text-[12.5px] text-ink-tertiary">
          {t(`mealPlan.panel.insightsSub.${period}`, {
            household: householdName,
          })}
        </p>
      </div>

      <PeriodControl value={period} onChange={setPeriod} />

      {error && !data && <InsightsError onRetry={() => void refetch()} />}
      {isPending && !error && <InsightsSkeleton />}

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
            <p className="text-[13px] text-ink-secondary">
              {t('mealPlan.panel.empty')}
            </p>
          ) : (
            <>
              {strip && <DayStrip cells={strip} />}

              {proteinItems.length > 0 && (
                <section>
                  <SectionLabel ai>
                    {t('mealPlan.panel.mainProtein')}
                  </SectionLabel>
                  <BarList items={proteinItems} fillClass="bg-action" />
                </section>
              )}

              {carbItems.length > 0 && (
                <section>
                  <SectionLabel ai>
                    {t('mealPlan.panel.baseLabel')}
                  </SectionLabel>
                  <BarList items={carbItems} fillClass="bg-action-ink" />
                </section>
              )}

              {data.tip && <TipCard tip={data.tip} onOpenRecipe={openRecipe} />}
            </>
          )}
        </>
      )}
    </div>
  )
}

export default InsightsPanel
