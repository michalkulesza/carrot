import { GRID_CLASS } from '../../RecipeGrid/helpers'
import RecipeGridCardSkeleton from '../RecipeGridCardSkeleton'

const CARD_COUNT = 12

/** Decorative twin of `RecipeGrid`, in the scroll wrapper the page puts it in. */
const RecipeGridSkeleton = () => (
  <div className="hidden overflow-hidden md:block md:min-h-0 md:flex-1">
    <div className={GRID_CLASS}>
      {Array.from({ length: CARD_COUNT }, (_, index) => (
        <RecipeGridCardSkeleton key={index} index={index} />
      ))}
    </div>
  </div>
)

export default RecipeGridSkeleton
