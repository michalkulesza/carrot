import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { UserPreferences } from '@carrot/shared/types'
import { updateHouseholdAllergens, updatePreferences } from '../../api/client'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useHousehold } from '../../context/useHousehold'

/** Saving and scope of the allergen list: the active household's, or the personal one without a household. */
export const useAllergenSettings = (
  preferences: UserPreferences | null,
  onPreferencesChange: (prefs: UserPreferences) => void
) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const {
    activeHouseholdId,
    activeHousehold,
    isLoadingHouseholds,
    refetchHouseholds,
  } = useHousehold()
  const { isLoading: preferencesLoading } = usePreferences()
  const [checksQueued, setChecksQueued] = useState(false)
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())

  const saveHouseholdAllergens = useCallback(
    async (householdId: string, data: string[]) => {
      const household = await updateHouseholdAllergens(householdId, data)
      refetchHouseholds()

      return household.checks_queued ?? 0
    },
    [refetchHouseholds]
  )

  const savePersonalAllergens = useCallback(
    async (data: string[]) => {
      const updated = await updatePreferences({ personal_allergens: data })
      onPreferencesChange(updated)

      return updated.checks_queued ?? 0
    },
    [onPreferencesChange]
  )

  const saveAllergens = useCallback(
    (data: string[]) => {
      const save = saveQueueRef.current
        .catch(() => {})
        .then(async () => {
          const queued = activeHousehold
            ? await saveHouseholdAllergens(activeHousehold.id, data)
            : await savePersonalAllergens(data)
          if (queued > 0) setChecksQueued(true)
          void qc.invalidateQueries({ queryKey: ['allergen-recheck-status'] })
        })
      saveQueueRef.current = save

      return save
    },
    [activeHousehold, saveHouseholdAllergens, savePersonalAllergens, qc]
  )

  const [prevHouseholdId, setPrevHouseholdId] = useState(activeHouseholdId)
  if (activeHouseholdId !== prevHouseholdId) {
    setPrevHouseholdId(activeHouseholdId)
    setChecksQueued(false)
  }

  const scopeLabel = activeHousehold
    ? t('settings.householdScope', { name: activeHousehold.name })
    : t('settings.myAllergensLabel')

  const allergens =
    activeHousehold?.allergens ?? preferences?.personal_allergens ?? []

  // Unknown until the households are known and, without a household, until the personal list is loaded.
  const isLoading =
    isLoadingHouseholds || (!activeHousehold && preferencesLoading)

  return { allergens, scopeLabel, isLoading, checksQueued, saveAllergens }
}
