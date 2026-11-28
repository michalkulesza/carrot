import { useTranslation } from 'react-i18next'
import { useAnalyticsConsent } from '@carrot/shared/hooks/useAnalyticsConsent'
import { SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'

const PrivacySection = () => {
  const { t } = useTranslation()
  const { isLoaded, consent, setConsent } = useAnalyticsConsent()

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
          onSwitchChange={setConsent}
        />
      </SettingsGroup>
    </>
  )
}

export default PrivacySection
