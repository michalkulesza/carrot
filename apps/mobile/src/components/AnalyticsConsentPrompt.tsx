import { useCallback, useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'

const AnalyticsConsentPrompt = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const hasPromptedRef = useRef(false)

  const handleAllow = useCallback(() => setConsent(true), [setConsent])
  const handleDecline = useCallback(() => setConsent(false), [setConsent])

  useEffect(() => {
    if (!isLoaded || consent !== null || hasPromptedRef.current) return

    hasPromptedRef.current = true
    Alert.alert(t('analyticsConsent.title'), t('analyticsConsent.message'), [
      { text: t('analyticsConsent.notNow'), style: 'cancel', onPress: handleDecline },
      { text: t('analyticsConsent.allow'), onPress: handleAllow },
    ])
  }, [isLoaded, consent, t, handleAllow, handleDecline])

  return null
}

export default AnalyticsConsentPrompt
