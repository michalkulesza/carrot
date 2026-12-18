import Skeleton from '../../Skeleton'
import SkeletonRegion from '../../Skeleton/SkeletonRegion'
import SkeletonText from '../../Skeleton/SkeletonText'

// The dialog panel is almost the default block colour, so use the translucent tone.
const TONE = 'sidebar'
const ROW_COUNT = 4
const TITLE_WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-2/3'] as const

/** The search field and library rows while the user's recipes load. */
const AddRecipeLibrarySkeleton = () => (
  <SkeletonRegion className="flex flex-col gap-2">
    <Skeleton tone={TONE} className="h-9 w-full rounded-lg md:h-8" />
    <ul className="flex max-h-44 flex-col gap-0.5 overflow-hidden">
      {Array.from({ length: ROW_COUNT }, (_, index) => (
        <li
          key={index}
          className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Skeleton tone={TONE} className="h-8 w-8 shrink-0 rounded" />
            <SkeletonText
              tone={TONE}
              className="min-w-0 flex-1 font-medium"
              width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]}
            />
          </div>
          <Skeleton tone={TONE} className="h-3 w-7 shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  </SkeletonRegion>
)

export default AddRecipeLibrarySkeleton
