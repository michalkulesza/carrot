import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

const NAME_WIDTHS = ['w-3/5', 'w-1/2', 'w-2/3', 'w-4/5']

interface AisleCardSkeletonProps {
  /** How many item rows the card shows. */
  rows: number
  /** Varies the item name widths between cards. */
  seed: number
}

/** Decorative twin of the phone `AisleCard`: aisle header with its progress track, then item rows. */
const AisleCardSkeleton = ({ rows, seed }: AisleCardSkeletonProps) => (
  <section className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-raised px-3 pb-0 pt-3">
    <div className="flex flex-col gap-1.5 px-1 pb-2 pt-0.5">
      <div className="flex items-center gap-2">
        <Skeleton className="h-2.5 w-2.5 rounded-full" />
        <SkeletonText
          className="flex-1 text-body font-extrabold"
          width="w-28"
        />
        <SkeletonText className="text-xs font-bold" width="w-12" />
      </div>
      <div className="h-1 rounded-full bg-control" />
    </div>
    <div>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="-mx-3 flex items-center gap-3 border-b border-line px-3.5 py-3 last:border-b-0 md:py-2"
        >
          <Skeleton className="h-6 w-6 shrink-0 rounded-full md:h-5 md:w-5" />
          <SkeletonText
            className="min-w-0 flex-1 text-body"
            width={NAME_WIDTHS[(index + seed) % NAME_WIDTHS.length]}
          />
        </div>
      ))}
    </div>
  </section>
)

export default AisleCardSkeleton
