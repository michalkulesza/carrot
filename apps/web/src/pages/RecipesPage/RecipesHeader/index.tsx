import type { ReactNode } from 'react'
import { Plus } from 'react-feather'
import { useTranslation } from 'react-i18next'
import type { RecipesView } from '../useRecipeBrowseState'
import SortFilterButton from './SortFilterButton'
import ViewToggle from './ViewToggle'

interface RecipesHeaderProps {
  totalCount: number
  searchSlot: ReactNode
  badgeCount: number
  view: RecipesView
  onViewChange: (view: RecipesView) => void
  onOpenSortFilter: () => void
  onAddRecipe: () => void
}

const RecipesHeader = ({
  totalCount,
  searchSlot,
  badgeCount,
  view,
  onViewChange,
  onOpenSortFilter,
  onAddRecipe,
}: RecipesHeaderProps) => {
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-30 hidden h-[72px] shrink-0 items-center gap-4 border-b border-line bg-background/80 px-6 backdrop-blur-md md:flex md:rounded-t-xl">
      <div className="flex shrink-0 items-baseline gap-2">
        <h1 className="text-xl font-bold leading-tight">{t('nav.recipes')}</h1>
        <span className="text-sm font-semibold text-ink-tertiary">
          {totalCount}
        </span>
      </div>
      <div className="mx-2 flex max-w-[480px] min-w-0 flex-1">{searchSlot}</div>
      <div className="ml-auto flex shrink-0 items-center gap-3">
        <SortFilterButton badgeCount={badgeCount} onClick={onOpenSortFilter} />
        <ViewToggle view={view} onChange={onViewChange} />
        <button
          type="button"
          onClick={onAddRecipe}
          className="flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-[13px] bg-action px-[18px] text-[15px] font-semibold text-action-foreground cursor-pointer transition-colors motion-reduce:transition-none hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden={true} />
          {t('addMenu.label')}
        </button>
      </div>
    </header>
  )
}

export default RecipesHeader
