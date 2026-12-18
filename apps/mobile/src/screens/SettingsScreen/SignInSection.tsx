import { useTranslation } from 'react-i18next'
import { SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'
import { useAppleConnect } from './useAppleConnect'

const SignInSection = () => {
  const { t } = useTranslation()
  const { available, isConnected, busy, connect } = useAppleConnect()

  if (!available) return null

  return (
    <>
      <SectionHeader variant="caption" title={t('settings.signInMethods')} />
      <SettingsGroup>
        {isConnected ? (
          <SettingsRow icon="apple.logo" title={t('settings.appleSignIn')} value={t('settings.appleConnected')} />
        ) : (
          <SettingsRow
            icon="apple.logo"
            title={t('settings.appleSignIn')}
            subtitle={t('settings.appleConnectHint')}
            accessory="chevron"
            loading={busy}
            onPress={connect}
          />
        )}
      </SettingsGroup>
    </>
  )
}

export default SignInSection
