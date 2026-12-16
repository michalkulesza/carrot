import { useEffect } from 'react'
import { useNavigate, type Location } from 'react-router-dom'
import type { RecipeOut } from '@carrot/shared/types'
import PublicRecipePage from '../../../pages/PublicRecipePage'
import { RECIPES_PATH } from '../../../routing/routeState'
import { useHousehold } from '../../../context/HouseholdContext'
import { useFocusMainOnUnmount } from '../../../hooks/useFocusMainOnUnmount'

const PublicRecipeOverlay = ({
  onAdded,
  location,
}: {
  onAdded: (recipe: RecipeOut) => Promise<void>
  location: Location
}) => {
  const { households, activeHouseholdId } = useHousehold()
  const navigate = useNavigate()
  useFocusMainOnUnmount()
  useEffect(() => {
    console.log('[PublicShare] authenticated recipe overlay mounted')
  }, [])

  return (
    <PublicRecipePage
      token={location.pathname.split('/')[2]}
      signedIn
      households={households}
      activeHouseholdId={activeHouseholdId}
      onAdded={onAdded}
      onClose={() => navigate(RECIPES_PATH)}
    />
  )
}

export default PublicRecipeOverlay
