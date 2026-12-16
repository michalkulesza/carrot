import { useCallback, useEffect, useRef, useState } from 'react'
import { useIsPresent } from 'framer-motion'
import { useNavigate, type Location } from 'react-router-dom'
import { useRecipe } from '@carrot/shared/hooks/useRecipes'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut } from '@carrot/shared/types'
import RecipeDetailModal from '../../RecipeDetailModal'
import {
  isNewStepNavigation,
  stepNavigationToken,
  type StepRequest,
} from '../../RecipeDetailModal/cookStart'
import RouteMessage from '../RouteMessage'
import { useHousehold } from '../../../context/HouseholdContext'
import { useFocusMainOnUnmount } from '../../../hooks/useFocusMainOnUnmount'
import { usePageTitle } from '../../../hooks/usePageTitle'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import { isRecipeId, parseStep } from '../../../routing/routeState'
import { getActiveAllergens } from '../../../pages/RecipesPage/helpers'

interface RecipeRouteOverlayProps {
  location: Location
  recipes: RecipeOut[]
  onUpdated: (recipe: RecipeOut) => void
  onDeleted: (id: string) => void
}

const RecipeRouteOverlay = ({
  location,
  recipes,
  onUpdated,
  onDeleted,
}: RecipeRouteOverlayProps) => {
  const isPresent = useIsPresent()
  useFocusMainOnUnmount()
  const navigate = useNavigate()
  const { activeHouseholdId, activeHousehold } = useHousehold()
  const { preferences } = usePreferences()
  const { openRelatedRecipe, openCookMode, closeCookMode, closeOverlay } =
    useRouteNavigation()
  const recipeId = location.pathname.split('/')[2] ?? null
  const validId = isRecipeId(recipeId) ? recipeId : null
  const initialRecipe = recipes.find((recipe) => recipe.id === validId)
  const {
    data: recipe,
    isLoading,
    isError,
    refetch,
  } = useRecipe(validId, activeHouseholdId ?? 'personal', initialRecipe)
  // Name the page after the recipe while the overlay is open; the page title returns on close.
  usePageTitle(isPresent ? recipe?.title : null)
  const rawStep = new URLSearchParams(location.search).get('step')
  const consumedStep = useRef<string | null>(null)
  const [stepRequest, setStepRequest] = useState<StepRequest | null>(null)
  const nextNonce = useRef(0)
  const handleStepHandled = useCallback(() => setStepRequest(null), [])
  const initialMode = (location.state as { recipeMode?: 'editing' } | null)
    ?.recipeMode
  const activeAllergens = getActiveAllergens(activeHousehold, preferences)

  const hasRecipe = Boolean(recipe)
  // One effect owns every replace-navigation so they cannot fight.
  useEffect(() => {
    if (!isPresent) return
    const params = new URLSearchParams(location.search)
    // Hand a ?step= to the modal as a one-shot request (once per navigation).
    if (
      hasRecipe &&
      isNewStepNavigation(consumedStep.current, location.key, rawStep)
    ) {
      const step = parseStep(rawStep)
      consumedStep.current = stepNavigationToken(location.key, rawStep ?? '')
      if (step) setStepRequest({ ...step, nonce: nextNonce.current++ })
    }
    const stripStep = hasRecipe && params.has('step')
    const strayHash = Boolean(location.hash) && location.hash !== '#cook'
    if (!stripStep && !strayHash) return
    params.delete('step')
    const query = params.toString()
    navigate(
      `${location.pathname}${query ? `?${query}` : ''}${strayHash ? '' : location.hash}`,
      { replace: true, state: location.state }
    )
  }, [
    hasRecipe,
    rawStep,
    location.key,
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
    isPresent,
  ])

  if (!validId)
    return (
      <RouteMessage title="recipes.recipeUnavailable" onClose={closeOverlay} />
    )
  if (isLoading) return <RouteMessage title="common.loading" />
  if (isError || !recipe)
    return (
      <RouteMessage
        title="recipes.recipeUnavailable"
        onClose={closeOverlay}
        retry={isError ? () => void refetch() : undefined}
      />
    )

  return (
    <RecipeDetailModal
      isExiting={!isPresent}
      recipe={recipe}
      onClose={() => closeOverlay()}
      onUpdated={onUpdated}
      onDeleted={(id) => {
        onDeleted(id)
        closeOverlay(true)
      }}
      onOpenRecipe={openRelatedRecipe}
      initialMode={initialMode}
      activeAllergens={activeAllergens}
      stepRequest={stepRequest}
      onStepHandled={handleStepHandled}
      cookModeOpen={location.hash === '#cook'}
      onOpenCookMode={openCookMode}
      onCloseCookMode={closeCookMode}
    />
  )
}

export default RecipeRouteOverlay
