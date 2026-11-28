import { useCallback, useEffect } from 'react'
import { analytics } from '../analytics'
import { usePreferences } from './usePreferences'

export const useAnalyticsConsent = () => {
  const { preferences, update } = usePreferences()
  const { mutate } = update
  const stored = preferences?.analytics_consent

  useEffect(() => {
    if (stored === true || stored === false) analytics.setConsent(stored)
  }, [stored])

  const setConsent = useCallback(
    (granted: boolean) => {
      analytics.setConsent(granted)
      mutate({ analytics_consent: granted })
    },
    [mutate],
  )

  return {
    isLoaded: stored !== undefined,
    consent: stored ?? null,
    setConsent,
  }
}
