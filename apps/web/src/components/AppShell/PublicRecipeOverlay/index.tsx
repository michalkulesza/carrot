import { useNavigate, type Location } from 'react-router-dom'
import type { RecipeOut } from '@carrot/shared/types'
import PublicRecipePage from '../../../pages/PublicRecipePage'
import { RECIPES_PATH } from '../../../routing/routeState'
import { useHousehold } from '../../../context/useHousehold'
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
