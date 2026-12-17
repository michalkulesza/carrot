import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import {
  THEME_COLORS,
  isForcedLightPath,
  readStoredTheme,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemePreference,
} from '../theme'
import { ThemeContext } from './useTheme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation()
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme)
  const [systemDark, setSystemDark] = useState(
    () => window.matchMedia(DARK_QUERY).matches
  )

  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY)
    const handleChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)

    query.addEventListener('change', handleChange)

    return () => query.removeEventListener('change', handleChange)
  }, [])

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next)
    writeStoredTheme(next)
  }, [])

  const systemTheme: ResolvedTheme = systemDark ? 'dark' : 'light'
  const preferredTheme = theme === 'auto' ? systemTheme : theme
  const resolvedTheme: ResolvedTheme = isForcedLightPath(pathname)
    ? 'light'
    : preferredTheme

  // Layout effect so navigating to a forced-light route never paints a dark frame.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[resolvedTheme])
  }, [resolvedTheme])

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
