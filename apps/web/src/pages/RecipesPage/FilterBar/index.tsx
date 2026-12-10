import {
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
}

// Phone-sized layout only; desktop uses DishTypeChips, ActiveFilterStrip and SortFilterCard.
const FilterBar = ({
  groups,
  filters,
  onToggleFilterFavourites,
  onToggleGroupValue,
}: FilterBarProps) => {
  return (
    <div className="mt-3 bg-surface-card text-ink-body md:mt-0">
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
      </div>
    </div>
  )
}

export default FilterBar
