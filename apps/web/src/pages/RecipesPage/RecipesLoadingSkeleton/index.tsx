import type { RecipesView } from '../viewStorage'
import RecipeCardSkeleton from './RecipeCardSkeleton'
import RecipeGridSkeleton from './RecipeGridSkeleton'
import RecipesTableSkeleton from './RecipesTableSkeleton'

const PHONE_CARD_COUNT = 5

interface RecipesLoadingSkeletonProps {
  view: RecipesView
  /** The narrow list beside the preview panel (always the table, never the grid). */
  compact?: boolean
}

/**
 * Decorative twin of the recipe list: cards on phones, the table or the grid from md up. Its parts are
 * direct children of the list column, like the real list, so it sits in the same place.
 */
const RecipesLoadingSkeleton = ({
  view,
  compact = false,
}: RecipesLoadingSkeletonProps) => (
  <>
    <div className="mt-4 flex flex-col gap-3 px-4 md:hidden">
      {Array.from({ length: PHONE_CARD_COUNT }, (_, index) => (
        <RecipeCardSkeleton key={index} index={index} />
      ))}
    </div>
    {view === 'grid' && !compact ? (
      <RecipeGridSkeleton />
    ) : (
      <RecipesTableSkeleton compact={compact} />
    )}
  </>
)

export default RecipesLoadingSkeleton
