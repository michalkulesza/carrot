const MOBILE_SKELETON_ROWS = [1, 2, 3]
const LIST_SKELETON_ROWS = [1, 2, 3, 4, 5, 6]
const GRID_SKELETON_CARDS = [1, 2, 3, 4, 5, 6, 7, 8]

// Mirrors the Recipes table columns: RECIPE, TIME, SERVES, KCAL, MACROS, BY.
const LIST_COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_72px_72px_72px_150px_96px] items-center gap-4'

const Bar = ({ className }: { className: string }) => (
  <div
    className={`rounded bg-control animate-pulse motion-reduce:animate-none ${className}`}
  />
)

const ListRow = () => (
  <div
    className={`${LIST_COLUMNS} px-4 py-3 border-b border-divider last:border-b-0`}
  >
    <div className="flex items-center gap-3 min-w-0">
      <Bar className="w-12 h-12 rounded-lg shrink-0" />
      <div className="flex flex-col gap-2 min-w-0 flex-1">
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
    <Bar className="w-7 h-7 rounded-full" />
  </div>
)

const GridCard = () => (
  <div className="rounded-card bg-surface-raised border border-divider overflow-hidden">
    <Bar className="aspect-[4/3] w-full rounded-none" />
    <div className="flex flex-col gap-2 p-3">
      <Bar className="h-4 w-3/4" />
      <Bar className="h-3 w-1/2" />
    </div>
  </div>
)

interface RecipesLoadingSkeletonProps {
  view?: 'list' | 'grid'
}

const RecipesLoadingSkeleton = ({
  view = 'list',
}: RecipesLoadingSkeletonProps) => (
  <div aria-busy="true" aria-hidden="true">
    <div className="md:hidden flex flex-col gap-3 px-4 mt-4">
      {MOBILE_SKELETON_ROWS.map((i) => (
        <div
          key={i}
          className="h-20 rounded-xl bg-control animate-pulse motion-reduce:animate-none"
        />
      ))}
    </div>
    {view === 'list' ? (
      <div className="hidden md:block px-6 mt-4">
        <div className="rounded-xl bg-surface-raised shadow-sm border border-divider overflow-hidden">
          {LIST_SKELETON_ROWS.map((i) => (
            <ListRow key={i} />
          ))}
        </div>
      </div>
    ) : (
      <div className="hidden md:grid grid-cols-3 xl:grid-cols-4 gap-4 px-6 mt-4">
        {GRID_SKELETON_CARDS.map((i) => (
          <GridCard key={i} />
        ))}
      </div>
    )}
  </div>
)

export default RecipesLoadingSkeleton
