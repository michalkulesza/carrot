import { useEffect, useRef } from 'react'
import { resolveSupportedLocale } from '../supportedLocales'
import { defaultWeekStartDay } from '../utils/defaultWeekStart'
import { usePreferences } from './usePreferences'

/**
 * A new account has no saved language yet (the server reports null). Without seeding it, the
 * server default would later flip the UI to English; instead save the language the user is
 * already browsing in. Also seeds the week start day for the locale. Runs once per mount and never overrides a language the user chose.
 */
export const useSeedLanguagePreference = (currentLanguage: string | undefined): void => {
  const { preferences, update } = usePreferences()
  const seeded = useRef(false)
  const { mutate } = update

  useEffect(() => {
    if (seeded.current || !preferences || preferences.language !== null) return
    const locale = resolveSupportedLocale(currentLanguage)
    if (!locale) return
    seeded.current = true
    // The server always reports a week start (default Monday), so seed the locale's own with it.
    mutate({ language: locale, week_start_day: defaultWeekStartDay(locale) })
  }, [preferences, currentLanguage, mutate])
}
