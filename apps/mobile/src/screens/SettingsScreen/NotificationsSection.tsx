import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'

const NotificationsSection = () => {
  const { t } = useTranslation()
  const { preferences, update } = usePreferences()
  const { mutate } = update

  // The preferences mutation is optimistic and ignores stale responses, so rapid taps end on the last value.
  const handleChange = useCallback((value: boolean) => mutate({ notify_household_activity: value }), [mutate])

  return (
    <>
      <SectionHeader variant="caption" title={t('settings.notifications')} />
      <SettingsGroup>
        <SettingsRow
          icon="bell"
          title={t('settings.householdNotifications')}
          subtitle={t('settings.householdNotificationsDesc')}
          accessory="switch"
          switchValue={preferences?.notify_household_activity ?? true}
          loading={preferences === null}
          onSwitchChange={handleChange}
        />
      </SettingsGroup>
    </>
  )
}

export default NotificationsSection
