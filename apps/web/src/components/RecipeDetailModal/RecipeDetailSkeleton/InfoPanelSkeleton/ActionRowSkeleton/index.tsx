import Skeleton from '../../../../Skeleton'
import SkeletonText from '../../../../Skeleton/SkeletonText'

const ACTION_WIDTHS = ['w-21', 'w-15', 'w-13', 'w-37', 'w-13'] as const

const ActionRowSkeleton = ({ desktop }: { desktop: boolean }) =>
  desktop ? (
    <div className="flex flex-wrap gap-4 text-sm font-bold">
      {ACTION_WIDTHS.map((width, index) => (
        <SkeletonText key={index} className="leading-tight" width={width} />
      ))}
    </div>
  ) : (
    <div className="flex gap-1 border-y border-line py-1">
      {ACTION_WIDTHS.map((_, index) => (
        <div
          key={index}
          className="flex h-14 flex-1 flex-col items-center justify-center gap-1"
        >
          <Skeleton className="h-4.25 w-4.25 rounded-full" />
          <SkeletonText className="text-xs" width="w-10" />
        </div>
      ))}
    </div>
  )

export default ActionRowSkeleton
