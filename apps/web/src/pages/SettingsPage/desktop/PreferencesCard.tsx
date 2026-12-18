import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { analytics } from '@carrot/shared/analytics'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { UnitSystem, UserPreferences } from '@carrot/shared/types'
import SegmentedControl, {
  type SegmentedControlOption,
} from '../../../components/SegmentedControl'
import { useTheme } from '../../../context/useTheme'
import type { ThemePreference } from '../../../theme'
import { useTimers } from '../../../context/useTimers'
import { LANGUAGE_CODES, WEEK_DAY_OPTIONS } from '../helpers'
import {
  ICON_BELL,
  ICON_CALENDAR,
  ICON_CLOCK,
  ICON_GLOBE,
  ICON_SUN,
  ICON_UNITS,
} from './icons'
import ControlSkeleton from '../ControlSkeleton'
import PreferenceSelect from './PreferenceSelect'
import RowSwitch from './RowSwitch'
import SettingsCard from './SettingsCard'
import SettingsRow from './SettingsRow'
import SettingsSection from './SettingsSection'
import TimerSettingsModal from './TimerSettingsModal'

interface PreferencesCardProps {
  preferences: UserPreferences | null
}

const PreferencesCard = ({ preferences }: PreferencesCardProps) => {
  const { t, i18n } = useTranslation()
  const { update, isLoading } = usePreferences()
  const { mutate: updatePreferences } = update
  const { theme, setTheme } = useTheme()
  const { timers } = useTimers()
  const [timersOpen, setTimersOpen] = useState(false)

  const unitOptions = useMemo<SegmentedControlOption<UnitSystem>[]>(
    () => [
      { value: 'metric', label: t('settings.metric') },
      { value: 'imperial', label: t('settings.imperial') },
      { value: 'original', label: t('settings.original') },
    ],
    [t]
  )
  const themeOptions = useMemo<SegmentedControlOption<ThemePreference>[]>(
    () => [
      { value: 'light', label: t('settings.appearanceLight') },
      { value: 'dark', label: t('settings.appearanceDark') },
      { value: 'auto', label: t('settings.appearanceAuto') },
    ],
    [t]
  )
  const languageOptions = useMemo(
    () =>
      LANGUAGE_CODES.map((code) => ({
        key: code,
        label: t(`languages.${code}`),
      })),
    [t]
  )
  const weekOptions = useMemo(
    () =>
      WEEK_DAY_OPTIONS.map((option) => ({
        key: option.key,
        label: t(option.labelKey),
      })),
    [t]
  )

  const handleUnits = useCallback(
    (value: UnitSystem) => updatePreferences({ unit_system: value }),
    [updatePreferences]
  )
  const handleLanguage = useCallback(
    (language: string) => {
      void i18n.changeLanguage(language)
      updatePreferences({ language })
    },
    [i18n, updatePreferences]
  )
  const handleWeekStart = useCallback(
    (key: string) => updatePreferences({ week_start_day: Number(key) }),
    [updatePreferences]
  )
  const handleTheme = useCallback(
    (next: ThemePreference) => {
      setTheme(next)
      analytics.track('theme_changed', { theme: next })
    },
    [setTheme]
  )
  const handleNotifications = useCallback(
    (value: boolean) => updatePreferences({ notify_household_activity: value }),
    [updatePreferences]
  )
  const handleTimersClose = useCallback(() => setTimersOpen(false), [])

  return (
    <SettingsSection id="preferences" label={t('settings.preferences')}>
      <SettingsCard>
        <SettingsRow
          iconPath={ICON_UNITS}
          title={t('settings.units')}
          trailing={
            isLoading ? (
              <ControlSkeleton kind="segmented" />
            ) : (
              <SegmentedControl
                ariaLabel={t('settings.units')}
                options={unitOptions}
                value={preferences?.unit_system ?? 'metric'}
                onChange={handleUnits}
              />
            )
          }
        />
        <SettingsRow
          iconPath={ICON_GLOBE}
          title={t('settings.language')}
          trailing={
            isLoading ? (
              <ControlSkeleton kind="select" />
            ) : (
              <PreferenceSelect
                label={t('settings.language')}
                value={
                  resolveSupportedLocale(preferences?.language) ??
                  resolveSupportedLocale(i18n.language) ??
                  'en'
                }
                options={languageOptions}
                onChange={handleLanguage}
              />
            )
          }
        />
        <SettingsRow
          iconPath={ICON_CALENDAR}
          title={t('settings.weekStartsOn')}
          sub={t('settingsPage.preferences.weekStartsSub')}
          trailing={
            isLoading ? (
              <ControlSkeleton kind="select" />
            ) : (
              <PreferenceSelect
                label={t('settings.weekStartsOn')}
                value={String(preferences?.week_start_day ?? 1)}
                options={weekOptions}
                onChange={handleWeekStart}
              />
            )
          }
        />
        <SettingsRow
          iconPath={ICON_SUN}
          title={t('settings.look')}
          trailing={
            <SegmentedControl
              ariaLabel={t('settings.look')}
              options={themeOptions}
              value={theme}
              onChange={handleTheme}
            />
          }
        />
        <SettingsRow
          iconPath={ICON_BELL}
          title={t('settings.householdNotifications')}
          sub={t('settings.householdNotificationsDesc')}
          trailing={
            isLoading ? (
              <ControlSkeleton kind="switch" />
            ) : (
              <RowSwitch
                label={t('settings.householdNotifications')}
                isSelected={preferences?.notify_household_activity ?? true}
                onChange={handleNotifications}
              />
            )
          }
        />
        <SettingsRow
          iconPath={ICON_CLOCK}
          title={t('settings.timers')}
          sub={
            timers.size > 0
              ? t('settingsPage.preferences.timersRunning', {
                  count: timers.size,
                })
              : t('timers.noTimers')
          }
          onClick={() => setTimersOpen(true)}
        />
      </SettingsCard>
      <TimerSettingsModal isOpen={timersOpen} onClose={handleTimersClose} />
    </SettingsSection>
  )
}

export default PreferencesCard
