import Skeleton from '../../../../components/Skeleton'
import SkeletonText from '../../../../components/Skeleton/SkeletonText'

interface PhoneSectionSkeletonProps {
  /** The real section heading. */
  label: string
  /** Labelled fields in the card. */
  rows: number
}

/** A phone settings section below the fold: real heading, card with label and field placeholders. */
const PhoneSectionSkeleton = ({ label, rows }: PhoneSectionSkeletonProps) => (
  <section className="flex flex-col gap-3">
    <p className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
      {label}
    </p>
    <div className="rounded-xl border border-line bg-surface-raised p-4 flex flex-col gap-4">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex flex-col gap-1.5">
          <SkeletonText className="text-sm font-medium" width="w-28" />
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      ))}
    </div>
  </section>
)

export default PhoneSectionSkeleton
