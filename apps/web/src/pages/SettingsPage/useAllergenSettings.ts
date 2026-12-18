import { useCallback, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { UserPreferences } from '@carrot/shared/types'
import { updateHouseholdAllergens, updatePreferences } from '../../api/client'
import { useAllergenLists } from '@carrot/shared/hooks/useAllergenLists'
import { useAuth } from '../../context/useAuth'
import { useHousehold } from '../../context/useHousehold'

/** Saving the user's own allergen list and, for household admins, the household's. */
export const useAllergenSettings = (
  onPreferencesChange: (prefs: UserPreferences) => void
) => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const { activeHousehold, isLoadingHouseholds, refetchHouseholds } =
    useHousehold()
  const { user } = useAuth()
  const { isLoading, personal, household, avoided } = useAllergenLists({
    activeHousehold,
    isLoadingHouseholds,
    userId: user?.id,
  })
  const householdId = household?.id ?? null
  const [checksQueued, setChecksQueued] = useState(false)
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve())

  // Both lists share one queue so saves go out in order; each save's target is fixed when it is requested.
  const enqueue = useCallback(
    (run: () => Promise<number>) => {
      const save = saveQueueRef.current
        .catch(() => {})
        .then(async () => {
          const queued = await run()
          if (queued > 0) setChecksQueued(true)
          void qc.invalidateQueries({ queryKey: ['allergen-recheck-status'] })
        })
      saveQueueRef.current = save

      return save
    },
    [qc]
  )

  const savePersonal = useCallback(
    (data: string[]) =>
      enqueue(async () => {
        const updated = await updatePreferences({ personal_allergens: data })
        onPreferencesChange(updated)

        return updated.checks_queued ?? 0
      }),
    [enqueue, onPreferencesChange]
  )

  const saveHousehold = useCallback(
    (data: string[]) => {
      const id = householdId
      if (!id) return Promise.reject(new Error('No active household'))

      return enqueue(async () => {
        try {
          const updated = await updateHouseholdAllergens(id, data)
          refetchHouseholds()

          return updated.checks_queued ?? 0
        } catch (error) {
          // A refused save may mean the user is no longer an admin: refresh so the editor drops away.
          void qc.invalidateQueries({ queryKey: ['members', id] })
          void qc.invalidateQueries({ queryKey: ['households'] })
          throw error
        }
      })
    },
    [householdId, enqueue, refetchHouseholds, qc]
  )

  const [prevHouseholdId, setPrevHouseholdId] = useState(householdId)
  if (householdId !== prevHouseholdId) {
    setPrevHouseholdId(householdId)
    setChecksQueued(false)
  }

  const summaryLabel = household
    ? t('settings.allergenScopeMember', { name: household.name })
    : t('settings.myAllergensLabel')

  return {
    isLoading,
    personal,
    household,
    avoided,
    summaryLabel,
    checksQueued,
    savePersonal,
    saveHousehold,
  }
}
