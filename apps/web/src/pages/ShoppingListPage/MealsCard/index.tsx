import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import MealRow from '../MealRow'
import MealsCardSkeleton from '../MealsCardSkeleton'
import SkeletonRegion from '../../../components/Skeleton/SkeletonRegion'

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

  if (isLoading)
    return (
      <SkeletonRegion>
        <MealsCardSkeleton />
      </SkeletonRegion>
    )

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-4 shadow-grid-card">
      <div>
        <h2 className="text-body font-bold text-ink">
          {t('shoppingList.mealsTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          {t('shoppingList.mealsHint')}
        </p>
      </div>
      {hasError && (
        <p className="text-meta text-danger">{t('shoppingList.loadFailed')}</p>
      )}
      {!hasError && entries.length === 0 && (
        <p className="text-meta text-ink-tertiary">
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
