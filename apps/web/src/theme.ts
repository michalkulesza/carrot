export const THEME_PREFERENCES = ['light', 'dark', 'auto'] as const

export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type ResolvedTheme = 'light' | 'dark'

// Also read by the pre-paint script that vite/themeBootPlugin.ts builds from these values.
export const THEME_STORAGE_KEY = 'carrot-theme'

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: '#fbf8f4',
  dark: '#14100d',
}

export const FORCED_LIGHT_PATHS = ['/marketing']
export const FORCED_LIGHT_PATH_PREFIXES = ['/r/']

export const isForcedLightPath = (pathname: string) =>
  FORCED_LIGHT_PATHS.includes(pathname) ||
  FORCED_LIGHT_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))

const isThemePreference = (value: string | null): value is ThemePreference =>
  THEME_PREFERENCES.some((preference) => preference === value)

export const readStoredTheme = (): ThemePreference => {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY)

    return isThemePreference(stored) ? stored : 'auto'
  } catch {
    return 'auto'
  }
}

export const writeStoredTheme = (theme: ThemePreference) => {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage can be unavailable (private mode, quota); the theme still applies for this visit.
  }
}
