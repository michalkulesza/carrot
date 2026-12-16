import { useTranslation } from 'react-i18next'
import { GRID_CLASS } from './RecipeGrid/helpers'

const MOBILE_SKELETON_ROWS = [1, 2, 3]
const LIST_SKELETON_ROWS = [1, 2, 3, 4, 5, 6]
const GRID_SKELETON_CARDS = [1, 2, 3, 4, 5, 6, 7, 8]

// Mirrors the Recipes table (components/RecipesTable/helpers.ts): RECIPE, TIME, SERVES, KCAL, MACROS, BY, actions.
const LIST_COLUMNS =
  'grid grid-cols-[minmax(260px,1fr)_90px_80px_80px_170px_70px_96px] items-center gap-3'

const Bar = ({ className }: { className: string }) => (
  <div
    className={`rounded bg-control animate-pulse motion-reduce:animate-none ${className}`}
  />
)

const ListRow = () => (
  <div className={`${LIST_COLUMNS} h-[68px] border-t border-line px-[18px]`}>
    <div className="flex min-w-0 items-center gap-3.5">
      <Bar className="h-11 w-11 shrink-0 rounded-[10px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Bar className="h-4 w-2/3" />
        <div className="flex gap-1.5">
          <Bar className="h-4 w-14 rounded-full" />
          <Bar className="h-4 w-16 rounded-full" />
        </div>
      </div>
    </div>
    <Bar className="h-4 w-12" />
    <Bar className="h-4 w-8" />
    <Bar className="h-4 w-10" />
    <Bar className="h-4 w-28" />
    <Bar className="h-7 w-7 rounded-full" />
    <div />
  </div>
)

// Mirrors RecipeGrid cards: image on top, title row and tag pills below.
const GridCard = () => (
  <div className="overflow-hidden rounded-[20px] bg-surface-raised shadow-[inset_0_0_0_1px_var(--color-line)]">
    <Bar className="h-[170px] w-full rounded-none" />
    <div className="flex flex-col gap-2 px-3.5 pb-3.5 pt-3">
      <Bar className="h-4 w-3/4" />
      <div className="flex gap-1.5">
        <Bar className="h-4 w-14 rounded-full" />
        <Bar className="h-4 w-16 rounded-full" />
      </div>
    </div>
  </div>
)

interface RecipesLoadingSkeletonProps {
  view?: 'list' | 'grid'
}

const RecipesLoadingSkeleton = ({
  view = 'list',
}: RecipesLoadingSkeletonProps) => {
  const { t } = useTranslation()

  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{t('common.loading')}</span>
      <div aria-hidden="true">
        <div className="md:hidden flex flex-col gap-3 px-4 mt-4">
          {MOBILE_SKELETON_ROWS.map((i) => (
            <div
              key={i}
              className="h-20 rounded-xl bg-control animate-pulse motion-reduce:animate-none"
            />
          ))}
        </div>
        {view === 'list' ? (
          <div className="hidden md:block mx-6">
            <div className="overflow-hidden rounded-t-card bg-surface-raised">
              <div className="h-10" />
              {LIST_SKELETON_ROWS.map((i) => (
                <ListRow key={i} />
              ))}
            </div>
          </div>
        ) : (
          <div className={`hidden md:grid ${GRID_CLASS}`}>
            {GRID_SKELETON_CARDS.map((i) => (
              <GridCard key={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default RecipesLoadingSkeleton
