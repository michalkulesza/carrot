const MONDAY = 1

interface WeekInfoMethods {
  getWeekInfo?: () => { firstDay: number }
  weekInfo?: { firstDay: number }
}

/** Locales whose region starts the week on Sunday, used where Intl week data is unavailable. */
const SUNDAY_REGIONS = new Set(['US', 'CA', 'MX', 'BR', 'JP', 'IL', 'AU', 'IN'])

/** Date#getDay value (0 = Sunday) for the locale's first weekday; Monday when unknown. */
export const defaultWeekStartDay = (language: string): number => {
  try {
    const locale = new Intl.Locale(language)
    const weekInfo = locale as unknown as WeekInfoMethods
    const info = weekInfo.getWeekInfo?.() ?? weekInfo.weekInfo
    if (info) return info.firstDay % 7
    const region = locale.maximize().region

    return region && SUNDAY_REGIONS.has(region) ? 0 : MONDAY
  } catch {
    return MONDAY
  }
}
