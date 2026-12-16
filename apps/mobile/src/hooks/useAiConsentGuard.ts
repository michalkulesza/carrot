import { useCallback, useRef } from 'react'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { requestAiConsentScreen } from '../lib/aiConsentScreen'

/**
 * `ensureAiConsent()` is true when an AI action may start. While preferences are still loading, or the API predates
 * the field, it lets the action through so the server decides; otherwise it opens the consent screen and returns false.
 */
export const useAiConsentGuard = () => {
  const { isLoaded, consent, isOff } = useAiConsent()
  const stateRef = useRef({ isLoaded, consent })
  stateRef.current = { isLoaded, consent }

  const ensureAiConsent = useCallback((): boolean => {
    const { isLoaded: loaded, consent: stored } = stateRef.current
    if (!loaded || stored === true) return true

    requestAiConsentScreen()

    return false
  }, [])

  return { ensureAiConsent, isAiOff: isOff }
}
