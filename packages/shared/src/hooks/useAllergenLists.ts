import { useMemo } from 'react'
import type { HouseholdOut } from '../types'
import { unionAllergens } from '../utils/unionAllergens'
import { useHouseholdRole } from './useHouseholdRole'
import { usePreferences } from './usePreferences'

export interface AllergenHousehold {
  id: string
  name: string
  allergens: string[]
  /** Only household admins may change the household's list. */
  canEdit: boolean
}

interface UseAllergenListsOptions {
  activeHousehold: HouseholdOut | null | undefined
  isLoadingHouseholds: boolean
  userId: string | undefined
}

const EMPTY: string[] = []

/** The user's own allergen list and, when in a household, the household's (editable by its admins only). */
export const useAllergenLists = ({ activeHousehold, isLoadingHouseholds, userId }: UseAllergenListsOptions) => {
  const { preferences } = usePreferences()
  const householdId = activeHousehold?.id ?? null
  const { isAdmin, isLoading: roleLoading } = useHouseholdRole(householdId, userId)

  const isLoading = isLoadingHouseholds || (!!activeHousehold && roleLoading) || preferences === null

  const storedPersonal = preferences?.personal_allergens
  const personal = useMemo(() => storedPersonal ?? EMPTY, [storedPersonal])

  const id = activeHousehold?.id
  const name = activeHousehold?.name
  const storedHousehold = activeHousehold?.allergens
  const household = useMemo<AllergenHousehold | null>(
    () =>
      id === undefined || name === undefined
        ? null
        : { id, name, allergens: storedHousehold ?? EMPTY, canEdit: isAdmin },
    [id, name, storedHousehold, isAdmin]
  )

  const householdAllergens = household?.allergens ?? null
  const avoided = useMemo(
    () => (householdAllergens ? unionAllergens(householdAllergens, personal) : personal),
    [householdAllergens, personal]
  )

  return { isLoading, personal, household, avoided }
}
