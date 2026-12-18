import SkeletonText from '../../../components/Skeleton/SkeletonText'
import AddItemRowSkeleton from '../AddItemRowSkeleton'
import AisleCardSkeleton from '../AisleCardSkeleton'
import BuyAgainCardSkeleton from '../BuyAgainCardSkeleton'

const AISLE_ROW_COUNTS = [4, 3, 3]

/** Decorative twin of the phone/tablet list: sticky summary, add row, "Buy again" and aisle cards. */
const PhoneSkeleton = () => (
  <>
    <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-sticky flex flex-col gap-2 border-b border-line bg-surface-raised px-5 pb-4 pt-3 md:static md:border-0 md:bg-transparent md:px-7 md:pb-0 md:pt-5.5">
      <div className="flex items-baseline gap-2">
        <SkeletonText className="text-title font-extrabold" width="w-24" />
        <SkeletonText className="flex-1 text-sm font-semibold" width="w-28" />
      </div>
      <div className="h-1.5 rounded-full bg-control" />
    </div>
    <div className="flex flex-col gap-3 px-3.5 pt-3.5 md:gap-4.5 md:px-7 md:pt-4.5">
      <AddItemRowSkeleton />
      <BuyAgainCardSkeleton />
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] md:gap-3.5">
        {AISLE_ROW_COUNTS.map((rows, index) => (
          <AisleCardSkeleton key={index} rows={rows} seed={index} />
        ))}
      </div>
    </div>
  </>
)

export default PhoneSkeleton
