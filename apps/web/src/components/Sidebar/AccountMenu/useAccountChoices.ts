import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { analytics } from '@carrot/shared/analytics'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { UnitSystem } from '@carrot/shared/types'
import { useTheme } from '../../../context/ThemeContext'
import type { ThemePreference } from '../../../theme'
import type { ContextMenuInlineChoice } from '../../ContextMenu/types'
import { THEME_ICON_PATH, UNITS_ICON_PATH } from '../Icons'

/** The account menu's Theme and Units rows. */
export const useAccountChoices = (): {
  theme: ContextMenuInlineChoice
  units: ContextMenuInlineChoice
} => {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()
  const { preferences, update } = usePreferences()
  const { mutate: updatePreferences } = update
  const unitSystem: UnitSystem = preferences?.unit_system ?? 'metric'

  const handleThemeChange = useCallback(
    (next: string) => {
      setTheme(next as ThemePreference)
      analytics.track('theme_changed', { theme: next as ThemePreference })
    },
    [setTheme]
  )

  const handleUnitsChange = useCallback(
    (next: string) => {
      if (next === unitSystem) return

      analytics.track('units_changed', {
        units: next === 'imperial' ? 'us' : 'metric',
      })
      // The preferences hook applies the change optimistically and rolls it back on error.
      updatePreferences(
        { unit_system: next as 'metric' | 'imperial' },
        {
          onError: () =>
            toast.danger(t('account.unitsFailed'), { timeout: 3000 }),
        }
      )
    },
    [unitSystem, updatePreferences, t]
  )

  return useMemo(
    () => ({
      theme: {
        id: 'theme',
        label: t('account.theme'),
        iconPath: THEME_ICON_PATH,
        options: [
          { id: 'light', label: t('settings.appearanceLight') },
          { id: 'dark', label: t('settings.appearanceDark') },
          { id: 'auto', label: t('settings.appearanceAuto') },
        ],
        value: theme,
        onChange: handleThemeChange,
      },
      units: {
        id: 'units',
        label: t('account.units'),
        iconPath: UNITS_ICON_PATH,
        options: [
          { id: 'metric', label: t('account.unitsMetric') },
          { id: 'imperial', label: t('account.unitsUS') },
        ],
        value: unitSystem,
        onChange: handleUnitsChange,
      },
    }),
    [t, theme, unitSystem, handleThemeChange, handleUnitsChange]
  )
}
