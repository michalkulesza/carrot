import { toISODate } from '@carrot/shared/utils/dateUtils'

export const DAYS_PER_WEEK = 7
export const VISIBLE_WEEKS = 2

const parseIso = (iso: string): Date => {
  const [year = NaN, month = NaN, day = NaN] = iso.split('-').map(Number)

  return new Date(year, month - 1, day)
}

export const addDays = (iso: string, days: number): string => {
  const date = parseIso(iso)
  date.setDate(date.getDate() + days)

  return toISODate(date)
}

/** First day of the week containing `iso`; `weekStartDay` follows Date#getDay (0 = Sunday). */
export const startOfWeek = (iso: string, weekStartDay: number): string =>
  addDays(iso, -((parseIso(iso).getDay() - weekStartDay + 7) % 7))

export const weekDays = (start: string): string[] =>
  Array.from({ length: DAYS_PER_WEEK }, (_, i) => addDays(start, i))

/** Whole weeks from `from` to `to`; both must be week starts. */
export const weeksBetween = (from: string, to: string): number =>
  Math.round(
    (parseIso(to).getTime() - parseIso(from).getTime()) /
      (DAYS_PER_WEEK * 24 * 3600 * 1000)
  )

/** Every YYYY-MM month the visible weeks touch (one or two). */
export const monthsTouched = (start: string): [string, string] => [
  start.slice(0, 7),
  addDays(start, DAYS_PER_WEEK * VISIBLE_WEEKS - 1).slice(0, 7),
]

/** Locale-aware day range, e.g. "7 – 13 Dec" or "28 Dec – 3 Jan" when the week spans two months. */
export const formatWeekRange = (start: string, locale: string): string => {
  // formatRange is missing from the configured TS lib typings.
  const format = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  }) as Intl.DateTimeFormat & {
    formatRange: (from: Date, to: Date) => string
  }

  return format.formatRange(
    parseIso(start),
    parseIso(addDays(start, DAYS_PER_WEEK - 1))
  )
}

export const formatWeekdayShort = (iso: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(parseIso(iso))

export const dayOfMonth = (iso: string): number => parseIso(iso).getDate()
