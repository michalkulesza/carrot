import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '@heroui/react'
import type { UnitSystem, UserPreferences } from '@carrot/shared/types'
import MenuSelect from '../../components/ContextMenu/MenuSelect'
import { resolveSupportedLocale } from '@carrot/shared/supportedLocales'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import ControlSkeleton from './ControlSkeleton'
import { LANGUAGE_CODES, WEEK_DAY_OPTIONS } from './helpers'

interface PreferencesSectionProps {
  preferences: UserPreferences | null
  wakeLockDefault: boolean
  onWakeLockDefaultChange: (enabled: boolean) => void
}

const PreferencesSection = ({
  preferences,
  wakeLockDefault,
  onWakeLockDefaultChange,
}: PreferencesSectionProps) => {
  const { t, i18n } = useTranslation()
  const { update, isLoading } = usePreferences()
  const { mutate: updatePreferences } = update

  const handleWeekStartChange = useCallback(
    (key: string) => {
      updatePreferences({ week_start_day: Number(key) })
    },
    [updatePreferences]
  )

  const handleUnitSystemChange = useCallback(
    (key: string) => {
      updatePreferences({ unit_system: key as UnitSystem })
    },
    [updatePreferences]
  )

  const handleLanguageChange = useCallback(
    (key: string) => {
      const lang = key
      i18n.changeLanguage(lang)
      updatePreferences({ language: lang })
    },
    [i18n, updatePreferences]
  )

  const handleWakeLockDefaultChange = useCallback(
    (value: boolean) => {
      onWakeLockDefaultChange(value)
    },
    [onWakeLockDefaultChange]
  )

  const weekOptions = useMemo(
    () =>
      WEEK_DAY_OPTIONS.map((opt) => ({
        id: String(opt.key),
        label: t(opt.labelKey),
      })),
    [t]
  )
  const unitOptions = useMemo(
    () => [
      { id: 'metric', label: t('settings.metric') },
      { id: 'imperial', label: t('settings.imperial') },
      { id: 'original', label: t('settings.original') },
    ],
    [t]
  )
  const languageOptions = useMemo(
    () =>
      LANGUAGE_CODES.map((code) => ({
        id: code,
        label: t(`languages.${code}`),
      })),
    [t]
  )
  const weekStartDayKey = String(preferences?.week_start_day ?? 1)
  const unitSystemKey = preferences?.unit_system ?? 'metric'
  const languageKey =
    resolveSupportedLocale(preferences?.language) ??
    resolveSupportedLocale(i18n.language) ??
    'en'

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-tertiary">
        {t('settings.preferences')}
      </h2>
      <div className="rounded-xl border border-line bg-surface-raised p-4 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            {t('settings.weekStartsOn')}
          </span>
          {isLoading ? (
            <ControlSkeleton kind="selectFull" />
          ) : (
            <MenuSelect
              label={t('settings.weekStartsOn')}
              value={weekStartDayKey}
              options={weekOptions}
              onChange={handleWeekStartChange}
              placement="below-start"
            />
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            {t('settings.unitSystem')}
          </span>
          {isLoading ? (
            <ControlSkeleton kind="selectFull" />
          ) : (
            <MenuSelect
              label={t('settings.unitSystem')}
              value={unitSystemKey}
              options={unitOptions}
              onChange={handleUnitSystemChange}
              placement="below-start"
            />
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{t('settings.language')}</span>
          {isLoading ? (
            <ControlSkeleton kind="selectFull" />
          ) : (
            <MenuSelect
              label={t('settings.language')}
              value={languageKey}
              options={languageOptions}
              onChange={handleLanguageChange}
              placement="below-start"
            />
          )}
        </div>
        {'wakeLock' in navigator && (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-line">
            <div>
              <p className="text-sm font-medium">
                {t('settings.keepScreenOnDefault')}
              </p>
              <p className="text-xs text-ink-tertiary">
                {t('settings.keepScreenOnDefaultDesc')}
              </p>
            </div>
            <Switch
              size="sm"
              aria-label={t('settings.keepScreenOnDefault')}
              isSelected={wakeLockDefault}
              onChange={handleWakeLockDefaultChange}
            >
              <Switch.Control>
                <Switch.Thumb />
              </Switch.Control>
            </Switch>
          </div>
        )}
      </div>
    </section>
  )
}

export default PreferencesSection
