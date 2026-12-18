import Skeleton from '../../../components/Skeleton'

type ControlSkeletonKind =
  | 'switch'
  | 'segmented'
  | 'select'
  | 'selectFull'
  | 'pill'

interface ControlSkeletonProps {
  kind: ControlSkeletonKind
  className?: string
}

// Sizes of the real controls: Switch (sm), SegmentedControl, MenuSelect and the allergen count pill.
const KIND_CLASS: Record<ControlSkeletonKind, string> = {
  switch: 'h-4 w-8 shrink-0 rounded-full',
  segmented: 'h-9.5 w-50 shrink-0 rounded-field',
  select: 'h-10 w-44 shrink-0 rounded-xl',
  selectFull: 'h-10 w-full rounded-xl',
  pill: 'h-5 w-16 shrink-0 rounded-full',
}

/** Decorative stand-in for a control that waits for the preferences; the row title next to it stays real. */
const ControlSkeleton = ({ kind, className = '' }: ControlSkeletonProps) => (
  <Skeleton className={`${KIND_CLASS[kind]} ${className}`} />
)

export default ControlSkeleton
