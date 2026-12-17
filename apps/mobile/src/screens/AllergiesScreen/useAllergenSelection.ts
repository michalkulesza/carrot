import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useIsFocused } from 'expo-router'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useHousehold } from '../../context/HouseholdContext'

const SEPARATOR = '\u0000'
const RECHECK_POLL_MS = 1_000

export const useAllergenSelection = () => {
  const { t } = useTranslation()
  const api = useApiClient()
  const { preferences, update } = usePreferences()
  const { activeHousehold, refetchHouseholds } = useHousehold()

  const currentAllergens = activeHousehold?.allergens ?? preferences?.personal_allergens ?? []
  const currentKey = currentAllergens.join(SEPARATOR)

  const [selected, setSelected] = useState<string[]>(currentAllergens)
  const [checksQueued, setChecksQueued] = useState(false)
  const selectedRef = useRef(selected)
  const saveQueueRef = useRef(Promise.resolve())
  const pendingSavesRef = useRef(0)
  const unmountedRef = useRef(false)
  const [settledTick, setSettledTick] = useState(0)

  const isFocused = useIsFocused()
  const { isOff: isAiOff } = useAiConsent()

  const { data: recheckStatus } = useQuery({
    queryKey: ['allergen-recheck-status', 'allergies-screen', activeHousehold?.id ?? null],
    queryFn: api.getAllergenRecheckStatus,
    // With AI off the rechecks never run, so there is nothing to poll.
    enabled: checksQueued && !isAiOff,
    refetchInterval: (query) => (isFocused && query.state.data?.done === false ? RECHECK_POLL_MS : false),
  })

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
    mutationFn: async (data: string[]) => {
      if (activeHousehold) {
        const household = await api.updateHouseholdAllergens(activeHousehold.id, data)
        await refetchHouseholds()

        return household.checks_queued ?? 0
      }

      const updated = await update.mutateAsync({ personal_allergens: data })

      return updated.checks_queued ?? 0
    },
  })

  const save = useCallback(
    async (data: string[]) => {
      const queued = await saveAllergens(data)
      if (queued > 0 && !unmountedRef.current) setChecksQueued(true)
    },
    [saveAllergens],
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
          await save(next)
        } catch (e) {
          Alert.alert(t('common.somethingWentWrong'), errorMessage(e, t, 'settings.failedToSave'))
        } finally {
          pendingSavesRef.current -= 1
          if (pendingSavesRef.current === 0 && !unmountedRef.current) setSettledTick((tick) => tick + 1)
        }
      })
    },
    [save, t],
  )

  return {
    selected,
    toggle,
    checksQueued,
    isAiOff,
    recheckStatus: recheckStatus ?? null,
    householdName: activeHousehold?.name ?? null,
  }
}
