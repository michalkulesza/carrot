import { Grid, List, Plus, Sliders } from 'react-feather'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import NextMealCardSkeleton from '../../../components/NextMealCardSkeleton'
import PageHeaderSkeleton from '../../../components/PageHeaderSkeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import DishTypeChipsSkeleton from '../DishTypeChipsSkeleton'
import FilterBarSkeleton from '../FilterBarSkeleton'
import RecipesLoadingSkeleton from '../RecipesLoadingSkeleton'
import SearchFieldSkeleton from '../SearchFieldSkeleton'
import { readPreviewId } from '../RecipePreview/helpers'
import { readStoredView } from '../viewStorage'

const VIEW_BUTTON_CLASS =
  'flex h-8 w-9 items-center justify-center rounded-field'
const ACTIVE_VIEW_CLASS = 'bg-surface-raised text-ink shadow-segment'
const IDLE_VIEW_CLASS = 'text-ink-secondary'

/** The whole recipes page before its code and data arrive: header, search, filters and the list. Decorative. */
const RecipesPageSkeleton = () => {
  const { t } = useTranslation()
  const view = readStoredView()
  const { search } = useLocation()
  // A deep link to an open preview: the list is the narrow one beside it.
  const previewOpen = readPreviewId(search) !== null

  return (
    <div className="md:relative md:flex md:h-[calc(100dvh-1rem)] md:min-h-0 md:min-w-0 md:flex-col md:overflow-hidden">
      <div className="md:hidden">
        <PageHeaderSkeleton title={t('nav.recipes')} />
        <div className="mt-3 px-4">
          <SearchFieldSkeleton />
        </div>
      </div>
      <header className="sticky top-0 z-sticky hidden h-18 shrink-0 items-center gap-4 border-b border-line bg-background px-6 md:flex md:rounded-t-xl">
        <div className="flex shrink-0 items-baseline gap-2">
          <p className="text-title font-bold leading-tight">
            {t('nav.recipes')}
          </p>
          <SkeletonText className="text-sm font-semibold" width="w-6" />
        </div>
        <div className="mx-2 flex max-w-120 min-w-0 flex-1">
          <SearchFieldSkeleton />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <span className="flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-thumb bg-control px-4 text-sm font-semibold text-ink">
            <Sliders size={16} aria-hidden={true} />
            {t('recipes.sortFilter')}
          </span>
          <div className="flex shrink-0 items-center gap-0.5 rounded-thumb bg-control p-1">
            <span
              className={`${VIEW_BUTTON_CLASS} ${view === 'list' ? ACTIVE_VIEW_CLASS : IDLE_VIEW_CLASS}`}
            >
              <List size={16} aria-hidden={true} />
            </span>
            <span
              className={`${VIEW_BUTTON_CLASS} ${view === 'grid' ? ACTIVE_VIEW_CLASS : IDLE_VIEW_CLASS}`}
            >
              <Grid size={16} aria-hidden={true} />
            </span>
          </div>
          <span className="flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-thumb bg-action px-4.5 text-body font-semibold text-action-foreground">
            <Plus size={18} strokeWidth={2.5} aria-hidden={true} />
            {t('addMenu.label')}
          </span>
        </div>
      </header>
      <div className="md:flex md:min-h-0 md:min-w-0 md:flex-1 md:flex-row">
        <div
          className={`w-full md:flex md:min-h-0 md:min-w-0 md:flex-none md:flex-col ${previewOpen ? 'md:w-100' : ''}`}
        >
          <div className="mt-3 px-4 md:hidden">
            <NextMealCardSkeleton />
          </div>
          <div className="md:hidden">
            <FilterBarSkeleton />
          </div>
          <DishTypeChipsSkeleton />
          <RecipesLoadingSkeleton view={view} compact={previewOpen} />
        </div>
        {previewOpen && (
          <div className="hidden h-full min-w-0 flex-1 border-l border-line bg-surface-page md:block" />
        )}
      </div>
    </div>
  )
}

export default RecipesPageSkeleton
