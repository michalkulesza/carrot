import { useCallback } from 'react'
import { analytics } from '@carrot/shared/analytics'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import { useRepeatGuard } from '../useRepeatGuard'

/** Start cooking / View recipe for Tonight's dish; each is ignored for a second after a click. */
export const useTonightActions = (recipeId: string | null) => {
  const { openRecipe } = useRouteNavigation()
  const cookRepeated = useRepeatGuard()
  const viewRepeated = useRepeatGuard()

  const startCooking = useCallback(() => {
    if (!recipeId || cookRepeated()) return

    analytics.track('tonight_cook_started', {})
    openRecipe(recipeId, { cook: true })
  }, [cookRepeated, openRecipe, recipeId])

  const viewRecipe = useCallback(() => {
    if (!recipeId || viewRepeated()) return

    openRecipe(recipeId)
  }, [openRecipe, recipeId, viewRepeated])

  return { startCooking, viewRecipe }
}
