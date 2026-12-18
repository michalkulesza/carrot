import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

/** Decorative twin of `MyRecipeRow` (without its `li`): thumbnail, title, household avatars, View button and menu. */
const MyRecipeRowSkeleton = () => (
  <div className="rounded-xl border border-line bg-surface-raised p-3 flex flex-col gap-2">
    <div className="flex items-center gap-3">
      <Skeleton className="w-10 h-10 rounded-lg shrink-0" />
      <div className="flex-1 min-w-0">
        <SkeletonText className="text-sm font-medium" width="w-40" />
        <Skeleton className="mt-1 h-6 w-6 rounded-full" />
      </div>
      <Skeleton className="h-8 w-14 shrink-0 rounded-lg" />
      <Skeleton className="size-8 shrink-0 rounded-lg" />
    </div>
  </div>
)

export default MyRecipeRowSkeleton
