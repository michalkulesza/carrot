import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'
import {
  DETAIL_COLUMNS,
  DETAIL_GRID_WIDTH_PX,
  PLAN_SLOT_CLASS,
} from '../../../../components/RecipesTable/helpers'

const TITLE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-3/4', 'w-2/3']
const CHIP_CLASS = 'h-5 rounded-full'

interface RecipeRowSkeletonProps {
  index: number
  compact: boolean
}

/** Decorative twin of `RecipeRow`; `index` varies the title width so the rows do not look stamped. */
const RecipeRowSkeleton = ({ index, compact }: RecipeRowSkeletonProps) => (
  <div
    className={`flex h-17 items-center border-t border-line px-4.5 text-sm ${compact ? 'rounded-2xl border-transparent' : ''}`}
  >
    <div className="flex min-w-0 flex-1 items-center gap-3.5">
      <Skeleton className="h-12.5 w-12.5 shrink-0 rounded-thumb" />
      <div className="min-w-0 flex-1">
        <SkeletonText
          className="text-body font-bold leading-snug"
          width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]}
        />
        {compact ? (
          <SkeletonText className="mt-0.75 text-xs" width="w-1/2" />
        ) : (
          <div className="mt-1.25 flex gap-1.25">
            <Skeleton className={`${CHIP_CLASS} w-14`} />
            <Skeleton className={`${CHIP_CLASS} w-16`} />
          </div>
        )}
      </div>
    </div>
    {!compact && (
      <div className="flex shrink-0 items-center pl-3">
        <div
          className="grid shrink-0 items-center gap-3"
          style={{
            gridTemplateColumns: DETAIL_COLUMNS,
            width: DETAIL_GRID_WIDTH_PX,
          }}
        >
          <SkeletonText width="w-14" />
          <SkeletonText width="w-6" />
          <SkeletonText width="w-8" />
          <div className="flex w-37.5 flex-col gap-1.25">
            <Skeleton className="h-1.5 rounded-[3px]" />
            <SkeletonText className="text-xs" width="w-24" />
          </div>
          <Skeleton className="h-7 w-7 rounded-full" />
        </div>
        <div className={PLAN_SLOT_CLASS} />
      </div>
    )}
    <div className="ml-3 w-7.5 shrink-0" />
  </div>
)

export default RecipeRowSkeleton
