import Skeleton from '../../../components/Skeleton'

const CATEGORY_CHIP_WIDTHS = [
  'w-22',
  'w-16',
  'w-16',
  'w-14',
  'w-19',
  'w-15',
  'w-19',
  'w-20',
]

/** Decorative twin of the phone `FilterBar`: the favourites chip and the category dropdowns still to arrive. */
const FilterBarSkeleton = () => (
  <div className="mt-3 bg-surface-card text-ink-body">
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <Skeleton className="h-8.5 w-8 shrink-0 rounded-field" />
      {CATEGORY_CHIP_WIDTHS.map((width, index) => (
        <Skeleton key={index} className={`h-7.5 rounded-field ${width}`} />
      ))}
    </div>
  </div>
)

export default FilterBarSkeleton
