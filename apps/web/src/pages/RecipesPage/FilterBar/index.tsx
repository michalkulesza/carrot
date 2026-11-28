import { useTranslation } from 'react-i18next'
import {
  activeFilterCount,
  selectedSlugsFor,
  type BrowseFilterState,
  type TaxonomyGroup,
} from '@carrot/shared/taxonomy'
import CategoryFilterDropdown from './CategoryFilterDropdown'
import FavouritesChip from './FavouritesChip'

interface FilterBarProps {
  groups: readonly TaxonomyGroup[]
  filters: BrowseFilterState
  onToggleFilterFavourites: () => void
  onToggleGroupValue: (group: TaxonomyGroup, slug: string) => void
  shownCount: number
  totalCount: number
  onClearAll: () => void
}

const FilterBar = ({
  groups,
  filters,
  onToggleFilterFavourites,
  onToggleGroupValue,
  shownCount,
  totalCount,
  onClearAll,
}: FilterBarProps) => {
  const { t } = useTranslation()
  const hasActiveFilters = activeFilterCount(filters) > 0

  return (
    <div className="mt-3 bg-toolbar font-nunito text-ink-soft md:mt-0">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:gap-2.5 md:px-[22px]">
        <FavouritesChip
          active={filters.favourite}
          onToggle={onToggleFilterFavourites}
        />

        {groups.map((group) => (
          <CategoryFilterDropdown
            key={group}
            group={group}
            selected={selectedSlugsFor(filters, group)}
            onToggle={onToggleGroupValue}
          />
        ))}

        <div className="ml-auto hidden shrink-0 items-center gap-3.5 text-sm font-bold md:flex">
          <span className="text-ink-subtle">
            {t('recipes.shownOfTotal', {
              shown: shownCount,
              total: totalCount,
            })}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="font-extrabold text-carrot-strong transition-colors hover:text-carrot-hover"
            >
              {t('recipes.clearAll')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default FilterBar
