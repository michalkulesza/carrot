import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'

const ROW_COUNT = 8

/** Recipe rows while the library loads; the caller wraps it in a `SkeletonRegion`. */
const RecipeRowsSkeleton = () => (
  <>
    {Array.from({ length: ROW_COUNT }, (_, index) => (
      <div
        key={index}
        className="flex items-center gap-3 rounded-control p-1.5"
      >
        <Skeleton className="h-10.5 w-10.5 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <SkeletonText className="text-sm font-bold" width="w-3/4" />
          <SkeletonText className="text-xs" width="w-1/3" />
        </div>
        <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
      </div>
    ))}
  </>
)

export default RecipeRowsSkeleton
