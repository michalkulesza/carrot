import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import BarList, { type BarItem } from './BarList'
import DayStrip from './DayStrip'
import {
  BASE_KEYS,
  DEFAULT_INSIGHT_PERIOD,
  PLACEHOLDER_INSIGHTS,
  PROTEIN_KEYS,
  type InsightPeriod,
} from './placeholderInsights'
import PeriodControl from './PeriodControl'
import SectionLabel from './SectionLabel'
import StatTile from './StatTile'
import TipCard from './TipCard'

interface InsightsPanelProps {
  householdName: string
}

const InsightsPanel = ({ householdName }: InsightsPanelProps) => {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<InsightPeriod>(DEFAULT_INSIGHT_PERIOD)
  const data = PLACEHOLDER_INSIGHTS[period]

  const proteinItems: BarItem[] = PROTEIN_KEYS.map((key) => ({
    key,
    label: t(`mealPlan.panel.protein.${key}`),
    count: data.protein[key],
    note: data.proteinNotes?.[key] ? t(data.proteinNotes[key]) : undefined,
  }))
  const baseItems: BarItem[] = BASE_KEYS.map((key) => ({
    key,
    label: t(`mealPlan.panel.base.${key}`),
    count: data.base[key],
  }))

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

      <div className="flex gap-2">
        <StatTile
          value={`${data.daysPlanned}/${data.daysTotal}`}
          label={t('mealPlan.panel.stat.daysPlanned')}
        />
        <StatTile
          value={String(data.differentDishes)}
          label={t('mealPlan.panel.stat.differentDishes')}
        />
        <StatTile
          value={String(data.takeaways)}
          label={t('mealPlan.panel.stat.takeaways')}
        />
      </div>

      {data.strip && <DayStrip cells={data.strip} />}

      <section>
        <SectionLabel ai>{t('mealPlan.panel.mainProtein')}</SectionLabel>
        <BarList items={proteinItems} fillClass="bg-action" />
      </section>

      <section>
        <SectionLabel ai>{t('mealPlan.panel.baseLabel')}</SectionLabel>
        <BarList items={baseItems} fillClass="bg-action-ink" />
      </section>

      <TipCard text={t(data.tipKey, data.tipValues)} />
    </div>
  )
}

export default InsightsPanel
