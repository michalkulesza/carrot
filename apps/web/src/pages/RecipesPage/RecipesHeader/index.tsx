import type { ReactNode } from 'react'
import { Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import type { RecipesView } from '../viewStorage'
import SortFilterButton from './SortFilterButton'
import ViewToggle from './ViewToggle'

interface RecipesHeaderProps {
  totalCount: number
  /** The list is still loading: the count is not known yet. */
  loading: boolean
  searchSlot: ReactNode
  badgeCount: number
  view: RecipesView
  onViewChange: (view: RecipesView) => void
  onOpenSortFilter: () => void
  onAddRecipe: () => void
}

const RecipesHeader = ({
  totalCount,
  loading,
  searchSlot,
  badgeCount,
  view,
  onViewChange,
  onOpenSortFilter,
  onAddRecipe,
}: RecipesHeaderProps) => {
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-sticky hidden h-18 shrink-0 items-center gap-4 border-b border-line bg-background px-6 md:flex md:rounded-t-xl">
      <div className="flex shrink-0 items-baseline gap-2">
        <h1 className="text-title font-bold leading-tight">
          {t('nav.recipes')}
        </h1>
        {loading ? (
          <SkeletonText className="text-sm font-semibold" width="w-6" />
        ) : (
          <span className="text-sm font-semibold text-ink-tertiary">
            {totalCount}
          </span>
        )}
      </div>
      <div className="mx-2 flex max-w-120 min-w-0 flex-1">{searchSlot}</div>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <SortFilterButton badgeCount={badgeCount} onClick={onOpenSortFilter} />
        <ViewToggle view={view} onChange={onViewChange} />
        <button
          type="button"
          onClick={onAddRecipe}
          className="flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-thumb bg-action px-4.5 text-body font-semibold text-action-foreground cursor-pointer transition-colors motion-reduce:transition-none hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden={true} />
          {t('addMenu.label')}
        </button>
      </div>
    </header>
  )
}

export default RecipesHeader
