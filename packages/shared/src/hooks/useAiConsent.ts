import { useCallback } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { PREFERENCES_MUTATION_KEY, usePreferences } from './usePreferences'

export const useAiConsent = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const { preferences, update } = usePreferences({ enabled })
  // The cache already shows an answer while it is being saved; this is true until the server has confirmed it.
  const isSaving = useIsMutating({ mutationKey: PREFERENCES_MUTATION_KEY }) > 0
  const { mutateAsync } = update
  const stored = preferences?.ai_consent

  // Resolves once the server has stored the answer and rejects when saving fails (the optimistic value is rolled back).
  const setConsent = useCallback(
    async (granted: boolean) => {
      await mutateAsync({ ai_consent: granted })
    },
    [mutateAsync],
  )

  return {
    // False while preferences load and for an API that predates the field, so callers let the server decide.
    isLoaded: stored !== undefined,
    consent: stored ?? null,
    isUnanswered: stored === null,
    isOff: stored === false,
    isSaving,
    setConsent,
  }
}
