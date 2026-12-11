import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import {
  facetCounts,
  PILL_GROUP_ORDER,
  selectedSlugsFor,
} from '@carrot/shared/taxonomy'
import FilterGroupSection from '../../../RecipesPage/SortFilterCard/FilterGroupSection'
import SortSection from '../../../RecipesPage/SortFilterCard/SortSection'
import type { PickerBrowse } from './usePickerBrowse'

interface FilterCardProps {
  recipes: RecipeOut[]
  browse: PickerBrowse
  shownCount: number
  onDone: () => void
}

const FilterCard = ({
  recipes,
  browse,
  shownCount,
  onDone,
}: FilterCardProps) => {
  const { t } = useTranslation()
  const counts = useMemo(
    () => facetCounts(recipes, browse.filters),
    [recipes, browse.filters]
  )

  return (
    <div className="rounded-[14px] bg-surface-card p-3.5">
      <div className="flex max-h-[340px] flex-col gap-5 overflow-y-auto pr-1">
        <SortSection
          sort={browse.sort}
          direction={browse.direction}
          onSort={browse.setSort}
        />
        {PILL_GROUP_ORDER.map((group) => (
          <FilterGroupSection
            key={group}
            group={group}
            selected={selectedSlugsFor(browse.filters, group)}
            counts={counts[group]}
            onToggle={browse.toggleFilter}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-divider pt-3">
        <button
          type="button"
          onClick={browse.clearAll}
          disabled={browse.activeFilterCount === 0}
          className="rounded-full px-2 py-1 text-[13px] font-bold text-action-ink transition-colors motion-reduce:transition-none enabled:hover:text-action-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-action disabled:cursor-default disabled:opacity-40"
        >
          {t('mealPlan.panel.clear')}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="h-8 rounded-[10px] bg-fill-strong px-3.5 text-[13px] font-semibold text-fill-strong-ink transition-opacity motion-reduce:transition-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fill-strong"
        >
          {t('mealPlan.panel.showCount', { count: shownCount })}
        </button>
      </div>
    </div>
  )
}

export default FilterCard
