export type SkeletonTone = 'default' | 'homeTonight' | 'tonight' | 'sidebar'

interface SkeletonProps {
  /** Size, radius and position. The background comes from `tone`. */
  className?: string
  /** The surface the block sits on. */
  tone?: SkeletonTone
}

const TONE_CLASS: Record<SkeletonTone, string> = {
  // The dark control colour is too close to the dark card to read as a block.
  default: 'bg-control dark:bg-control-hover',
  homeTonight: 'bg-home-tonight-control',
  tonight: 'bg-tonight-ink/15',
  sidebar: 'bg-overlay-hover',
}

/** One decorative placeholder block. Wrap the loading area in a single `SkeletonRegion` to announce it. */
const Skeleton = ({ className = '', tone = 'default' }: SkeletonProps) => (
  <span
    aria-hidden="true"
    className={`block animate-pulse motion-reduce:animate-none ${TONE_CLASS[tone]} ${className}`}
  />
)

export default Skeleton
