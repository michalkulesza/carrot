import Skeleton, { type SkeletonTone } from '..'

interface SkeletonTextProps {
  /** The text classes of the real element (size, leading, margins), so the line keeps its height. */
  className?: string
  /** Width class of the bar. */
  width?: string
  tone?: SkeletonTone
}

/** Stands in for one line of text: exactly one line box tall, with a thinner bar centred in it. */
const SkeletonText = ({
  className = '',
  width = 'w-full',
  tone,
}: SkeletonTextProps) => (
  <span aria-hidden="true" className={`flex h-lh items-center ${className}`}>
    <Skeleton
      tone={tone}
      className={`h-3/5 max-w-full rounded-full ${width}`}
    />
  </span>
)

export default SkeletonText
