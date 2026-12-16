import { useCallback, useRef } from 'react'
import { Alert } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useAiConsent } from '@carrot/shared/hooks/useAiConsent'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'
import { requestAiConsentScreen } from '../../lib/aiConsentScreen'
import { showAnalyticsConsentAlert } from '../../lib/analyticsConsentAlert'

const PrivacySection = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const { isLoaded: isAiConsentLoaded, consent: aiConsent, setConsent: setAiConsent } = useAiConsent()
  const isAlertOpenRef = useRef(false)
  const isSavingAiRef = useRef(false)

  const handleAiSwitchChange = useCallback(
    async (value: boolean) => {
      if (value) {
        requestAiConsentScreen()
        return
      }
      if (isSavingAiRef.current) return

      isSavingAiRef.current = true
      try {
        await setAiConsent(false)
      } catch {
        Alert.alert(t('common.somethingWentWrong'), t('aiConsent.saveError'))
      } finally {
        isSavingAiRef.current = false
      }
    },
    [setAiConsent, t],
  )

  const handleSwitchChange = useCallback(
    (value: boolean) => {
      if (!value) {
        setConsent(false)
        return
      }
      if (isAlertOpenRef.current) return

      isAlertOpenRef.current = true
      const closeAlert = () => {
        isAlertOpenRef.current = false
      }
      showAnalyticsConsentAlert(t, {
        onAllow: () => {
          closeAlert()
          setConsent(true)
        },
        onDecline: closeAlert,
        cancelable: true,
        onDismiss: closeAlert,
      })
    },
    [t, setConsent],
  )

  return (
    <>
      <SectionHeader variant="caption" title={t('settings.privacy')} />
      <SettingsGroup>
        <SettingsRow
          icon="sparkles"
          title={t('settings.aiFeatures')}
          subtitle={t('settings.aiFeaturesDesc')}
          accessory="switch"
          switchValue={aiConsent === true}
          loading={!isAiConsentLoaded}
          onSwitchChange={handleAiSwitchChange}
        />
        <SettingsRow
          icon="chart.bar"
          title={t('settings.shareUsageData')}
          subtitle={t('settings.shareUsageDataDesc')}
          accessory="switch"
          switchValue={consent === true}
          loading={!isLoaded}
          onSwitchChange={handleSwitchChange}
        />
      </SettingsGroup>
    </>
  )
}

export default PrivacySection
