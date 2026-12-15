import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import MealRow from '../MealRow'

interface MealsCardProps {
  entries: MealPlanEntry[]
  todayIso: string
  isLoading: boolean
  hasError: boolean
  onToggleShopped: (entry: MealPlanEntry) => void
}

const MealsCard = ({
  entries,
  todayIso,
  isLoading,
  hasError,
  onToggleShopped,
}: MealsCardProps) => {
  const { t, i18n } = useTranslation()

  return (
    <section className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface-raised p-4 shadow-grid-card">
      <div>
        <h2 className="text-base font-bold text-ink">
          {t('shoppingList.mealsTitle')}
        </h2>
        <p className="mt-0.5 text-[12.5px] text-ink-secondary">
          {t('shoppingList.mealsHint')}
        </p>
      </div>
      {isLoading && (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-10 animate-pulse rounded-xl bg-control motion-reduce:animate-none"
            />
          ))}
        </div>
      )}
      {!isLoading && hasError && (
        <p className="text-[13px] text-danger">
          {t('shoppingList.loadFailed')}
        </p>
      )}
      {!isLoading && !hasError && entries.length === 0 && (
        <p className="text-[13px] text-ink-tertiary">
          {t('shoppingList.mealsEmpty')}
        </p>
      )}
      {entries.length > 0 && (
        <ul className="flex flex-col">
          {entries.map((entry) => (
            <MealRow
              key={entry.id}
              entry={entry}
              isToday={entry.date === todayIso}
              locale={i18n.language}
              onToggleShopped={onToggleShopped}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

export default MealsCard
