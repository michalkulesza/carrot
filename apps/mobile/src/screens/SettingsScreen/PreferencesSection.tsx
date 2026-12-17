import { errorMessage } from '@carrot/shared/api/errorMessage'
import { useCallback, useRef, type ReactNode } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { SFSymbol } from 'expo-symbols'
import type { UnitSystem, UserPreferences } from '@carrot/shared/types'
import { menuIcons, ROW_MENU, useContextMenu, type ContextMenuAnchor, type ContextMenuItem } from '../../components/ContextMenu'
import { AppText, Button, SectionHeader, SettingsGroup, SettingsRow } from '../../components/ui'
import { useAppearanceMode } from '../../context/ColorSchemeContext'
import { useScreenLoading } from '../../hooks/useScreenLoading'
import { persistLanguage } from '../../i18n'
import { APPEARANCE_OPTIONS, LANGUAGES, UNIT_OPTIONS, WEEK_START_OPTIONS } from './helpers'
import { styles } from './styles'

const DEFAULT_WEEK_START = 1
const LIGHT_ICON_COLOR = '#E0A21B'
const DARK_ICON_COLOR = '#7C6FE0'

const APPEARANCE_ICONS = {
  light: { icon: menuIcons.sun, iconColor: LIGHT_ICON_COLOR },
  dark: { icon: menuIcons.moon, iconColor: DARK_ICON_COLOR },
  system: { icon: menuIcons.gear, iconColor: undefined },
} as const

interface PickerRowProps {
  icon: SFSymbol
  title: string
  value: string
  onPick: (anchor: ContextMenuAnchor) => void
}

const PickerRow = ({ icon, title, value, onPick }: PickerRowProps) => {
  const rowRef = useRef<View>(null)
  const handlePress = useCallback(() => {
    rowRef.current?.measureInWindow((x, y, width, height) => onPick({ x, y, width, height }))
  }, [onPick])

  return (
    <View ref={rowRef} collapsable={false}>
      <SettingsRow icon={icon} title={title} value={value} accessory="chevron" onPress={handlePress} />
    </View>
  )
}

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
          {errorMessage(error, t, 'common.somethingWentWrong')}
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
  const { openMenu } = useContextMenu()
  const { showSpinner } = useScreenLoading(isLoading)
  const { mode: appearanceMode, setMode: setAppearanceMode } = useAppearanceMode()

  const languageCode = resolveSupportedLocale(preferences?.language) ?? resolveSupportedLocale(i18n.language) ?? 'en'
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
        onError: (e) => Alert.alert(t('common.somethingWentWrong'), errorMessage(e, t, 'settings.failedToSave')),
      })
    },
    [update, t],
  )

  const handleUnitPicker = useCallback(
    (anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = UNIT_OPTIONS.map(({ value, labelKey }) => ({
        key: value,
        label: t(labelKey),
        checked: value === unitSystem,
        onPress: () => {
          if (value !== unitSystem) savePreferences({ unit_system: value })
        },
      }))

      openMenu({ anchor, ...ROW_MENU, title: t('settings.units'), items })
    },
    [t, openMenu, unitSystem, savePreferences],
  )

  const handleAppearancePicker = useCallback(
    (anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = APPEARANCE_OPTIONS.map(({ value, labelKey }) => ({
        key: value,
        label: t(labelKey),
        ...APPEARANCE_ICONS[value],
        checked: value === appearanceMode,
        onPress: () => {
          if (value !== appearanceMode) setAppearanceMode(value)
        },
      }))

      openMenu({ anchor, ...ROW_MENU, title: t('settings.look'), items })
    },
    [t, openMenu, appearanceMode, setAppearanceMode],
  )

  const handleRetry = useCallback(() => void refetch(), [refetch])

  const handleLanguageChange = useCallback(
    (code: string) => {
      void i18n.changeLanguage(code)
      void persistLanguage(code)
      savePreferences({ language: code })
    },
    [i18n, savePreferences],
  )

  const handleLanguagePicker = useCallback(
    (anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = LANGUAGES.map(({ code, labelKey }) => ({
        key: code,
        label: t(labelKey),
        checked: code === languageCode,
        onPress: () => {
          if (code !== languageCode) handleLanguageChange(code)
        },
      }))

      openMenu({ anchor, ...ROW_MENU, title: t('settings.language'), items })
    },
    [t, openMenu, languageCode, handleLanguageChange],
  )

  const handleWeekStartPicker = useCallback(
    (anchor: ContextMenuAnchor) => {
      const items: ContextMenuItem[] = WEEK_START_OPTIONS.map(({ value, labelKey }) => ({
        key: String(value),
        label: t(labelKey),
        checked: value === weekStartDay,
        onPress: () => {
          if (value !== weekStartDay) savePreferences({ week_start_day: value })
        },
      }))

      openMenu({ anchor, ...ROW_MENU, title: t('settings.weekStartsOn'), items })
    },
    [t, openMenu, weekStartDay, savePreferences],
  )

  return (
    <>
      <SectionHeader variant="caption" title={t('settings.preferences')} />
      <PreferencesBody loading={showSpinner} error={error} onRetry={handleRetry}>
        <SettingsGroup>
          <PickerRow icon="scalemass" title={t('settings.units')} value={unitLabel} onPick={handleUnitPicker} />
          <PickerRow icon="globe" title={t('settings.language')} value={languageLabel} onPick={handleLanguagePicker} />
          <PickerRow icon="calendar" title={t('settings.weekStartsOn')} value={weekStartLabel} onPick={handleWeekStartPicker} />
          <PickerRow icon="circle.lefthalf.filled" title={t('settings.look')} value={appearanceLabel} onPick={handleAppearancePicker} />
        </SettingsGroup>
      </PreferencesBody>
    </>
  )
}

export default PreferencesSection
