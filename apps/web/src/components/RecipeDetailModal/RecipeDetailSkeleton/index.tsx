import DesktopLayoutSkeleton from './DesktopLayoutSkeleton'
import PhoneLayoutSkeleton from './PhoneLayoutSkeleton'

/** Decorative body of the recipe dialog; the caller wraps it in one `SkeletonRegion`. */
const RecipeDetailSkeleton = () => (
  <>
    <DesktopLayoutSkeleton />
    <PhoneLayoutSkeleton />
  </>
)

export default RecipeDetailSkeleton
