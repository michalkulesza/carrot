import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorStatus } from '@carrot/shared/api/errors'
import { analytics } from '@carrot/shared/analytics'
import type { RecipeOut } from '@carrot/shared/types'
import { useRecipe } from '@carrot/shared/hooks/useRecipes'
import { useHousehold } from '../../../context/HouseholdContext'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import AddToListPopover from '../../../components/AddToListPopover'
import AssignToMealPlanModal from '../../../components/AssignToMealPlanModal'
import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'
import type { RecipesView } from '../viewStorage'
import PreviewActions from './PreviewActions'
import PreviewError from './PreviewError'
import PreviewHeader from './PreviewHeader'
import PreviewHero from './PreviewHero'
import PreviewIngredients from './PreviewIngredients'
import PreviewSkeleton from './PreviewSkeleton'
import PreviewStats from './PreviewStats'
import { usePreviewEscape } from './usePreviewEscape'

interface PreviewBodyProps {
  recipeId: string
  /** The list's copy of the recipe, shown while the detail loads. */
  initialRecipe?: RecipeOut
  view: RecipesView
  onClose: () => void
  onDeleted?: () => void
}

type PreviewAction = 'plan' | 'add_to_list' | 'cook' | 'open_full'

const PreviewBody = ({
  recipeId,
  initialRecipe,
  view,
  onClose,
  onDeleted,
}: PreviewBodyProps) => {
  const { activeHouseholdId } = useHousehold()
  const { openRecipe } = useRouteNavigation()
  const {
    data: recipe,
    isLoading,
    error,
    refetch,
  } = useRecipe(recipeId, activeHouseholdId ?? 'personal', initialRecipe)
  const [addToListAnchor, setAddToListAnchor] =
    useState<ContextMenuAnchor | null>(null)
  const [planOpen, setPlanOpen] = useState(false)

  usePreviewEscape(onClose, planOpen)

  const notFound = getErrorStatus(error) === 404
  useEffect(() => {
    if (notFound) (onDeleted ?? onClose)()
  }, [notFound, onClose, onDeleted])

  // `view` changing while open is not a new open, so the open event reads it from a ref.
  const viewRef = useRef(view)
  useEffect(() => {
    viewRef.current = view
  }, [view])

  // Once per opened recipe (switching rows counts as a new open).
  const openedRecipeRef = useRef<string | null>(null)
  useEffect(() => {
    // Guards the StrictMode double effect run.
    if (openedRecipeRef.current === recipeId) return
    openedRecipeRef.current = recipeId
    analytics.track('recipe_preview_opened', { view: viewRef.current })
  }, [recipeId])

  const track = (action: PreviewAction) =>
    analytics.track('recipe_preview_action', { action })

  const handlePlan = useCallback(() => {
    track('plan')
    setPlanOpen(true)
  }, [])
  const handleClosePlan = useCallback(() => setPlanOpen(false), [])
  const handleAddToList = useCallback(
    (anchor: ContextMenuAnchor) => {
      // The button toggles: pressing it while the popover is open closes it.
      if (addToListAnchor) {
        setAddToListAnchor(null)

        return
      }
      track('add_to_list')
      setAddToListAnchor(anchor)
    },
    [addToListAnchor]
  )
  const handleCloseAddToList = useCallback(() => setAddToListAnchor(null), [])
  const handleCook = useCallback(() => {
    track('cook')
    openRecipe(recipeId, { cook: true })
  }, [openRecipe, recipeId])
  const handleOpenFull = useCallback(() => {
    track('open_full')
    openRecipe(recipeId)
  }, [openRecipe, recipeId])
  const handleRetry = useCallback(() => void refetch(), [refetch])

  if (!recipe) {
    if (isLoading || notFound) return <PreviewSkeleton />

    return <PreviewError onRetry={handleRetry} />
  }

  return (
    <>
      <PreviewHero recipe={recipe} onClose={onClose} />
      <PreviewHeader recipe={recipe} />
      <PreviewActions
        onPlan={handlePlan}
        onAddToList={handleAddToList}
        onCook={handleCook}
      />
      <PreviewStats recipe={recipe} />
      <PreviewIngredients recipe={recipe} onOpenFull={handleOpenFull} />
      {addToListAnchor && (
        <AddToListPopover
          key={recipe.id}
          recipeId={recipe.id}
          initialRecipe={recipe}
          anchor={addToListAnchor}
          onClose={handleCloseAddToList}
        />
      )}
      <AssignToMealPlanModal
        isOpen={planOpen}
        onClose={handleClosePlan}
        recipeId={recipe.id}
      />
    </>
  )
}

export default PreviewBody
