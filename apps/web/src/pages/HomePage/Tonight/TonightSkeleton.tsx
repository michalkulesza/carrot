import Skeleton from '../../../components/Skeleton'
import SkeletonText from '../../../components/Skeleton/SkeletonText'

const BUTTON = 'h-11.5 rounded-control'

/** The tonight card while the next planned day loads; the caller wraps it in a `SkeletonRegion`. */
const TonightSkeleton = () => (
  <div className="flex gap-4 rounded-3xl bg-home-tonight p-4.5 shadow-home-tonight lg:gap-5">
    <Skeleton
      tone="homeTonight"
      className="size-22 shrink-0 rounded-popup lg:size-30 lg:rounded-hero"
    />
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <SkeletonText
        tone="homeTonight"
        className="text-xs font-extrabold uppercase tracking-widest"
        width="w-40"
      />
      <SkeletonText
        tone="homeTonight"
        className="text-title leading-tight lg:text-display"
        width="w-2/3"
      />
      <SkeletonText tone="homeTonight" className="text-sm" width="w-48" />
      <div className="mt-auto flex flex-wrap items-center gap-2.5 pt-1">
        <Skeleton tone="homeTonight" className={`${BUTTON} w-37`} />
        <Skeleton tone="homeTonight" className={`${BUTTON} w-35`} />
        <Skeleton tone="homeTonight" className={`${BUTTON} size-11.5`} />
      </div>
    </div>
  </div>
)

export default TonightSkeleton
