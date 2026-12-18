import { Star } from 'react-feather'
import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'

const TITLE_WIDTHS = ['w-4/5', 'w-3/5', 'w-2/3']

interface RecipeCardSkeletonProps {
  index: number
}

/** Decorative twin of the phone `RecipeCard`: thumbnail, title, stat pills, tags and the action column. */
const RecipeCardSkeleton = ({ index }: RecipeCardSkeletonProps) => (
  <div className="flex w-full items-start gap-3 rounded-xl bg-surface-raised p-3 shadow-sm">
    <Skeleton className="h-16 w-16 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1">
      <SkeletonText
        className="text-sm font-semibold leading-snug"
        width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]}
      />
      <div className="mt-1.5 flex flex-wrap gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-14 rounded-full" />
        <Skeleton className="h-5 w-12 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <Skeleton className="h-6 w-14 rounded-full" />
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-6 w-12 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-1 self-center">
      <span className="flex h-8 w-8 items-center justify-center text-ink-tertiary">
        <Star size={14} aria-hidden={true} />
      </span>
      <span
        aria-hidden="true"
        className="flex h-7.5 w-7.5 items-center justify-center text-subtitle leading-none text-ink-secondary"
      >
        ⋯
      </span>
    </div>
  </div>
)

export default RecipeCardSkeleton
