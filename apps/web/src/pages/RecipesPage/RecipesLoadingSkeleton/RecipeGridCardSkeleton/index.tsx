import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'

const TITLE_WIDTHS = ['w-3/4', 'w-1/2', 'w-2/3']

interface RecipeGridCardSkeletonProps {
  index: number
}

/** Decorative twin of `RecipeGridCard`: photo on top, title row and tag chips below. */
const RecipeGridCardSkeleton = ({ index }: RecipeGridCardSkeletonProps) => (
  <div className="flex flex-col overflow-hidden rounded-card bg-surface-raised shadow-[inset_0_0_0_1px_var(--color-line),var(--elevation-grid-card)]">
    <Skeleton className="h-42.5 w-full" />
    <div className="flex min-w-0 flex-col gap-2 px-3.5 pb-3.5 pt-3">
      <div className="flex items-center gap-2">
        <SkeletonText
          className="min-w-0 flex-1 text-body font-bold"
          width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]}
        />
        <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
      </div>
      <div className="flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 gap-1.25">
          <Skeleton className="h-5.5 w-14 rounded-full" />
          <Skeleton className="h-5.5 w-16 rounded-full" />
        </div>
        <SkeletonText className="shrink-0 text-xs" width="w-10" />
      </div>
    </div>
  </div>
)

export default RecipeGridCardSkeleton
