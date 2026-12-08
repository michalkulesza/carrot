import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { showAnalyticsConsentAlert } from '../lib/analyticsConsentAlert'

const AnalyticsConsentPrompt = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const hasPromptedRef = useRef(false)

  const handleAllow = useCallback(() => setConsent(true), [setConsent])
  const handleDecline = useCallback(() => setConsent(false), [setConsent])

  useEffect(() => {
    if (!isLoaded || consent !== null || hasPromptedRef.current) return

    hasPromptedRef.current = true
    showAnalyticsConsentAlert(t, { onAllow: handleAllow, onDecline: handleDecline })
  }, [isLoaded, consent, t, handleAllow, handleDecline])

  return null
}

export default AnalyticsConsentPrompt
