import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useSegments } from 'expo-router'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { showAnalyticsConsentAlert } from '../lib/analyticsConsentAlert'

const AnalyticsConsentPrompt = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const { isUnanswered: isAiConsentUnanswered } = useAiConsent()
  const segments = useSegments()
  const hasPromptedRef = useRef(false)
  // Only one question at a time: the AI consent screen goes first and must be gone before this alert shows.
  const isAiConsentPending = isAiConsentUnanswered || segments.some((segment) => segment === 'ai-consent')

  const handleAllow = useCallback(() => setConsent(true), [setConsent])
  const handleDecline = useCallback(() => setConsent(false), [setConsent])

  useEffect(() => {
    if (!isLoaded || consent !== null || isAiConsentPending || hasPromptedRef.current) return

    hasPromptedRef.current = true
    showAnalyticsConsentAlert(t, { onAllow: handleAllow, onDecline: handleDecline })
  }, [isLoaded, consent, isAiConsentPending, t, handleAllow, handleDecline])

  return null
}

export default AnalyticsConsentPrompt
