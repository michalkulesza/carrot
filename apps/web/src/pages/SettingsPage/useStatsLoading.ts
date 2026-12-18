import { useRecipeStats } from '@carrot/shared/hooks/useRecipes'
import { useHousehold } from '../../context/useHousehold'

/**
 * True while the recipe stats wait for their first load. Same query as the app shell (deduplicated).
 * The stats query only starts once a household exists, so it also waits while households load.
 */
export const useStatsLoading = () => {
  const { households, isLoadingHouseholds } = useHousehold()
  const { isLoading } = useRecipeStats(households.length > 0)

  return isLoadingHouseholds || isLoading
}
