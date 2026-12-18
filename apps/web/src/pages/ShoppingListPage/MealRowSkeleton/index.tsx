import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

const TITLE_WIDTHS = ['w-3/4', 'w-3/5', 'w-4/5']

interface MealRowSkeletonProps {
  index: number
}

/** Decorative twin of `MealRow`: checkbox, photo, title and day lines, and the "Add" button. */
const MealRowSkeleton = ({ index }: MealRowSkeletonProps) => (
  <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
    <Skeleton className="h-5.5 w-5.5 shrink-0 rounded-md" />
    <Skeleton className="h-10 w-10 shrink-0 rounded-[11px]" />
    <span className="flex min-w-0 flex-1 flex-col">
      <SkeletonText
        className="text-sm font-bold"
        width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]}
      />
      <SkeletonText className="text-xs" width="w-1/3" />
    </span>
    <Skeleton className="h-8 w-16 shrink-0 rounded-field" />
  </div>
)

export default MealRowSkeleton
