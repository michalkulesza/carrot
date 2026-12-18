import Skeleton from './Skeleton'
import SkeletonText from './Skeleton/SkeletonText'

interface NextMealCardSkeletonProps {
  compact?: boolean
}

/** Decorative stand-in for NextMealCard; same frame, photo and button sizes so nothing moves on load. */
const NextMealCardSkeleton = ({
  compact = false,
}: NextMealCardSkeletonProps) => {
  if (compact) {
    return (
      <span className="mx-auto block h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-tonight">
        <Skeleton tone="tonight" className="h-full w-full" />
      </span>
    )
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl bg-tonight p-3 shadow-sidebar-card">
      <SkeletonText
        tone="tonight"
        width="w-16"
        className="text-label font-extrabold uppercase tracking-caps"
      />
      <Skeleton tone="tonight" className="h-27.5 w-full rounded-xl" />
      <SkeletonText
        tone="tonight"
        width="w-3/4"
        className="text-body font-extrabold leading-tight"
      />
      <Skeleton tone="tonight" className="h-9 w-full rounded-xl" />
    </div>
  )
}

export default NextMealCardSkeleton
