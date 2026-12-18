import { useTranslation } from 'react-i18next'
import MealRowSkeleton from '../MealRowSkeleton'

const ROW_COUNT = 6

/** Decorative twin of `MealsCard`: the real title and hint, rows still to arrive. */
const MealsCardSkeleton = () => {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-4 shadow-grid-card">
      <div>
        <p className="text-body font-bold text-ink">
          {t('shoppingList.mealsTitle')}
        </p>
        <p className="mt-0.5 text-xs text-ink-secondary">
          {t('shoppingList.mealsHint')}
        </p>
      </div>
      <div className="flex flex-col">
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          <MealRowSkeleton key={index} index={index} />
        ))}
      </div>
    </section>
  )
}

export default MealsCardSkeleton
