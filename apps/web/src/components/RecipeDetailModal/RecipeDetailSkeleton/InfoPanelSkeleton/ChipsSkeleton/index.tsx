import Skeleton from '../../../../Skeleton'

const CHIP_WIDTHS = ['w-18', 'w-18', 'w-22', 'w-16', 'w-20'] as const

const ChipsSkeleton = () => (
  <div className="flex flex-wrap gap-1.5">
    {CHIP_WIDTHS.map((width, index) => (
      <Skeleton key={index} className={`h-5.5 rounded-full ${width}`} />
    ))}
  </div>
)

export default ChipsSkeleton
