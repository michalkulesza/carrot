import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'
import { showAnalyticsConsentAlert } from '../../lib/analyticsConsentAlert'

const PrivacySection = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()
  const isAlertOpenRef = useRef(false)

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
