import { useTranslation } from 'react-i18next'
import {
  DETAIL_COLUMNS,
  DETAIL_GRID_WIDTH_PX,
  FULL_LIST_MIN_WIDTH_CLASS,
  PLAN_SLOT_CLASS,
} from '../../../../components/RecipesTable/helpers'
import RecipeRowSkeleton from '../RecipeRowSkeleton'

const ROW_COUNT = 14
const HEADER_CLASS =
  'whitespace-nowrap text-label font-bold uppercase tracking-caps text-ink-tertiary'

interface RecipesTableSkeletonProps {
  compact: boolean
}

/** Decorative twin of `RecipesTable`: the wrapper, the real column labels and placeholder rows. */
const RecipesTableSkeleton = ({ compact }: RecipesTableSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <div className="mx-6 hidden min-h-0 min-w-0 flex-1 overflow-hidden rounded-t-card bg-surface-raised text-ink md:block">
      <div className={compact ? undefined : FULL_LIST_MIN_WIDTH_CLASS}>
        <div className="flex h-10 items-center px-4.5">
          <p className={`min-w-0 flex-1 ${HEADER_CLASS}`}>
            {t('recipes.colRecipe')}
          </p>
          {!compact && (
            <div className="flex shrink-0 items-center pl-3">
              <div
                className="grid shrink-0 items-center gap-3"
                style={{
                  gridTemplateColumns: DETAIL_COLUMNS,
                  width: DETAIL_GRID_WIDTH_PX,
                }}
              >
                <p className={HEADER_CLASS}>{t('recipes.totalTime')}</p>
                <p className={HEADER_CLASS}>{t('recipes.serves')}</p>
                <p className={HEADER_CLASS}>{t('recipes.colKcal')}</p>
                <p className={HEADER_CLASS}>
                  {t('recipes.colMacrosPerServing')}
                </p>
                <p className={HEADER_CLASS}>{t('recipes.colBy')}</p>
              </div>
              <div className={PLAN_SLOT_CLASS} />
            </div>
          )}
          <div className="ml-3 w-7.5 shrink-0" />
        </div>
        {Array.from({ length: ROW_COUNT }, (_, index) => (
          <RecipeRowSkeleton key={index} index={index} compact={compact} />
        ))}
      </div>
    </div>
  )
}

export default RecipesTableSkeleton
