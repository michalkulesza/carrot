import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useHousehold } from '../../context/HouseholdContext'

interface AllergenSelectionOptions {
  /** The household whose list is edited, or null for the person's own list. Fixed for the hook's lifetime. */
  householdId: string | null
  allergens: string[]
  onChecksQueued: () => void
}

interface SaveVariables {
  householdId: string | null
  data: string[]
}

const SEPARATOR = '\u0000'

export const useAllergenSelection = ({ householdId, allergens: currentAllergens, onChecksQueued }: AllergenSelectionOptions) => {
  const { t } = useTranslation()
  const api = useApiClient()
  const queryClient = useQueryClient()
  const { update } = usePreferences()
  const { refetchHouseholds } = useHousehold()

  const currentKey = currentAllergens.join(SEPARATOR)

  const [selected, setSelected] = useState<string[]>(currentAllergens)
  const selectedRef = useRef(selected)
  const saveQueueRef = useRef(Promise.resolve())
  const pendingSavesRef = useRef(0)
  const unmountedRef = useRef(false)
  const [settledTick, setSettledTick] = useState(0)

  useEffect(() => {
    if (pendingSavesRef.current > 0 || selectedRef.current.join(SEPARATOR) === currentKey) return

    selectedRef.current = currentAllergens
    setSelected(currentAllergens)
  }, [currentKey, settledTick])

  useEffect(() => {
    unmountedRef.current = false

    return () => {
      unmountedRef.current = true
    }
  }, [])

  const { mutateAsync: saveAllergens } = useMutation({
    mutationFn: async (variables: SaveVariables) => {
      if (variables.householdId) {
        const household = await api.updateHouseholdAllergens(variables.householdId, variables.data)
        await refetchHouseholds()

        return household.checks_queued ?? 0
      }

      const updated = await update.mutateAsync({ personal_allergens: variables.data })

      return updated.checks_queued ?? 0
    },
  })

  const save = useCallback(
    async (variables: SaveVariables) => {
      const queued = await saveAllergens(variables)
      if (queued > 0) onChecksQueued()
    },
    [onChecksQueued, saveAllergens],
  )

  // A failed household save may mean the person lost admin rights: reload the role and the household so the screen can drop to read-only.
  const refreshHouseholdAccess = useCallback(
    async (target: string) => {
      await queryClient.invalidateQueries({ queryKey: ['members', target] })
      await refetchHouseholds()
    },
    [queryClient, refetchHouseholds],
  )

  const toggle = useCallback(
    (key: string) => {
      const next = selectedRef.current.includes(key)
        ? selectedRef.current.filter((item) => item !== key)
        : [...selectedRef.current, key]

      selectedRef.current = next
      setSelected(next)
      pendingSavesRef.current += 1

      saveQueueRef.current = saveQueueRef.current.then(async () => {
        try {
          await save({ householdId, data: next })
        } catch (e) {
          Alert.alert(t('common.somethingWentWrong'), errorMessage(e, t, 'settings.failedToSave'))
          if (householdId) await refreshHouseholdAccess(householdId).catch(() => undefined)
        } finally {
          pendingSavesRef.current -= 1
          if (pendingSavesRef.current === 0 && !unmountedRef.current) setSettledTick((tick) => tick + 1)
        }
      })
    },
    [householdId, refreshHouseholdAccess, save, t],
  )

  return { selected, toggle }
}
