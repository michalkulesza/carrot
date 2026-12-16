import { useEffect, useRef } from 'react'
import { useRootNavigationState, useSegments } from 'expo-router'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useAuth } from '../context/AuthContext'
import { requestAiConsentScreen } from '../lib/aiConsentScreen'

// Asks signed-in users who never answered. Preferences are persisted in the query cache, so only a loaded
// `null` counts: `undefined` (still loading, an older cache or an API without the field) never prompts.
const AiConsentGate = () => {
  const { user, onboarding } = useAuth()
  const { isUnanswered } = useAiConsent()
  const segments = useSegments()
  const isNavigationReady = Boolean(useRootNavigationState()?.key)
  const promptedUserIdRef = useRef<string | null>(null)
  const userId = user?.id ?? null
  const isInAuthFlow = segments[0] === '(auth)'
  const shouldPrompt = userId !== null && !onboarding && !isInAuthFlow && isUnanswered && isNavigationReady

  useEffect(() => {
    if (!shouldPrompt || promptedUserIdRef.current === userId) return

    // Once per user per launch: if saving the answer ever left it unanswered, the screen must not reopen in a loop.
    promptedUserIdRef.current = userId
    requestAiConsentScreen()
  }, [shouldPrompt, userId])

  return null
}

export default AiConsentGate
