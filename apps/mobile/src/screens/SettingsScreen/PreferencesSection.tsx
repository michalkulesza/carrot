import { useCallback, type ReactNode } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { UnitSystem, UserPreferences } from '@carrot/shared/types'
import { AppText, Button, SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'
import { useAppearanceMode } from '../../context/ColorSchemeContext'
import { useActionMenu } from '../../context/DialogContext'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import { persistLanguage } from '../../i18n'
import { APPEARANCE_OPTIONS, LANGUAGES, UNIT_OPTIONS, WEEK_START_OPTIONS } from './helpers'
import { styles } from './styles'

const DEFAULT_WEEK_START = 1

interface PreferencesBodyProps {
  loading: boolean
  error: Error | null
  onRetry: () => void
  children: ReactNode
}

const PreferencesBody = ({ loading, error, onRetry, children }: PreferencesBodyProps) => {
  const { t } = useTranslation()

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      </View>
    )
  }

  if (error) {
    return (
      <View style={styles.errorBlock}>
        <AppText variant="body" tone="error">
          {error.message}
        </AppText>
        <Button variant="secondary" size="sm" label={t('common.tryAgain')} onPress={onRetry} />
      </View>
    )
  }

  return <>{children}</>
}

const PreferencesSection = () => {
  const { t, i18n } = useTranslation()
  const { preferences, isLoading, error, refetch, update } = usePreferences()
  const showActionMenu = useActionMenu()
  const { showSpinner } = useScreenLoading(isLoading)
  const { mode: appearanceMode, setMode: setAppearanceMode } = useAppearanceMode()


  const languageCode = preferences?.language ?? i18n.language
  const languageLabel = t(LANGUAGES.find((language) => language.code === languageCode)?.labelKey ?? 'languages.en')
  const weekStartDay = preferences?.week_start_day ?? DEFAULT_WEEK_START
  const weekStartLabel = t(WEEK_START_OPTIONS.find((option) => option.value === weekStartDay)?.labelKey ?? 'settings.monday')
  const unitSystem: UnitSystem = preferences?.unit_system ?? 'metric'
  const unitLabel = t(UNIT_OPTIONS.find((option) => option.value === unitSystem)?.labelKey ?? 'settings.metric')
  const appearanceLabel = t(
    APPEARANCE_OPTIONS.find((option) => option.value === appearanceMode)?.labelKey ?? 'settings.appearanceAuto',
  )

  const savePreferences = useCallback(
    (data: Partial<UserPreferences>) => {
      update.mutate(data, {
        onError: (e) => Alert.alert(t('common.somethingWentWrong'), e instanceof Error ? e.message : t('settings.failedToSave')),
      })
    },
    [update, t],
  )

  const handleUnitPicker = useCallback(() => {
    const options = UNIT_OPTIONS.map(({ value, labelKey }) => ({
      label: t(labelKey),
      selected: value === unitSystem,
      onPress: () => {
        if (value !== unitSystem) savePreferences({ unit_system: value })
      },
    }))

    showActionMenu({ options })
  }, [t, showActionMenu, unitSystem, savePreferences])

  const handleAppearancePicker = useCallback(() => {
    const options = APPEARANCE_OPTIONS.map(({ value, labelKey }) => ({
      label: t(labelKey),
      selected: value === appearanceMode,
      onPress: () => {
        if (value !== appearanceMode) setAppearanceMode(value)
      },
    }))

    showActionMenu({ options })
  }, [t, showActionMenu, appearanceMode, setAppearanceMode])

  const handleRetry = useCallback(() => void refetch(), [refetch])

  const handleLanguageChange = useCallback(
    (code: string) => {
      void i18n.changeLanguage(code)
      void persistLanguage(code)
      savePreferences({ language: code })
    },
    [i18n, savePreferences],
  )

  const handleLanguagePicker = useCallback(() => {
    const options = LANGUAGES.map(({ code, labelKey }) => ({
      label: t(labelKey),
      selected: code === languageCode,
      onPress: () => handleLanguageChange(code),
    }))

    showActionMenu({ options })
  }, [t, showActionMenu, languageCode, handleLanguageChange])

  const handleWeekStartPicker = useCallback(() => {
    const options = WEEK_START_OPTIONS.map(({ value, labelKey }) => ({
      label: t(labelKey),
      selected: value === weekStartDay,
      onPress: () => savePreferences({ week_start_day: value }),
    }))

    showActionMenu({ options })
  }, [t, showActionMenu, weekStartDay, savePreferences])

  return (
    <>
      <SectionHeader variant="caption" title={t('settings.preferences')} />
      <PreferencesBody loading={showSpinner} error={error} onRetry={handleRetry}>
        <SettingsGroup>
          <SettingsRow
            icon="scalemass"
            title={t('settings.units')}
            value={unitLabel}
            accessory="chevron"
            onPress={handleUnitPicker}
          />
          <SettingsRow
            icon="globe"
            title={t('settings.language')}
            value={languageLabel}
            accessory="chevron"
            onPress={handleLanguagePicker}
          />
          <SettingsRow
            icon="calendar"
            title={t('settings.weekStartsOn')}
            value={weekStartLabel}
            accessory="chevron"
            onPress={handleWeekStartPicker}
          />
          <SettingsRow
            icon="circle.lefthalf.filled"
            title={t('settings.look')}
            value={appearanceLabel}
            accessory="chevron"
            onPress={handleAppearancePicker}
          />
        </SettingsGroup>
      </PreferencesBody>
    </>
  )
}

export default PreferencesSection
