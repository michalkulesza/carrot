import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'
import { CARD, IDEAS_GRID } from '../styles'

const CARD_COUNT = 4

/** The ideas header row and cards while recipes or the plan load; the caller wraps it in a `SkeletonRegion`. */
const IdeasSkeleton = () => (
  <>
    <div className="flex min-h-7 min-w-0 items-baseline justify-between gap-3">
      <SkeletonText className="text-subtitle font-bold" width="w-56" />
      <SkeletonText className="text-xs" width="w-28" />
    </div>
    <div className={IDEAS_GRID}>
      {Array.from({ length: CARD_COUNT }, (_, index) => (
        <div key={index} className={`relative flex items-center ${CARD}`}>
          <div className="flex min-w-0 flex-1 items-center gap-3 p-2 pr-14">
            <Skeleton className="size-13 shrink-0 rounded-thumb" />
            <div className="flex min-w-0 flex-1 flex-col">
              <SkeletonText className="text-sm font-bold" width="w-3/4" />
              <SkeletonText className="text-xs" width="w-1/2" />
            </div>
          </div>
          <Skeleton className="absolute right-3 size-7.5 rounded-full" />
        </div>
      ))}
    </div>
  </>
)

export default IdeasSkeleton
