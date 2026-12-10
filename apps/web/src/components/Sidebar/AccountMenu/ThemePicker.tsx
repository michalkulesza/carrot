import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { analytics } from '@carrot/shared/analytics'
import { useTheme } from '../../../context/ThemeContext'
import type { ThemePreference } from '../../../theme'
import SegmentedControl from '../../SegmentedControl'

const ThemePicker = () => {
  const { t } = useTranslation()
  const { theme, setTheme } = useTheme()

  const options = useMemo(
    () => [
      { value: 'light' as const, label: t('settings.appearanceLight') },
      { value: 'dark' as const, label: t('settings.appearanceDark') },
      { value: 'auto' as const, label: t('settings.appearanceAuto') },
    ],
    [t]
  )

  const handleChange = useCallback(
    (next: ThemePreference) => {
      setTheme(next)
      analytics.track('theme_changed', { theme: next })
    },
    [setTheme]
  )

  return (
    <SegmentedControl
      options={options}
      value={theme}
      onChange={handleChange}
      ariaLabel={t('settings.look')}
    />
  )
}

export default ThemePicker
