import type { InsightCount } from '@carrot/shared/types'
import { addDays } from '../../weekUtils'
import type { BarItem } from './BarList'

export type StripCell = 'r' | 'q' | 'n'

/** One strip cell: what was planned and the calendar day (YYYY-MM-DD) it stands for. */
export interface StripDay {
  kind: StripCell
  date: string
}

const STRIP_CELLS: ReadonlySet<string> = new Set(['r', 'q', 'n'])

/** Parses the API strip string; unknown characters are treated as "nothing". */
export const parseStrip = (strip: string | null): StripCell[] | null =>
  strip
    ? strip.split('').map((c) => (STRIP_CELLS.has(c) ? (c as StripCell) : 'n'))
    : null

/**
 * Pairs each strip cell with its date. The API strip runs oldest to `today` inclusive (one char
 * per day), so the last cell is `today` and cell `i` is `today - (length - 1 - i)` days.
 */
export const toStripDays = (
  strip: string | null,
  today: string
): StripDay[] | null => {
  const cells = parseStrip(strip)

  return (
    cells?.map((kind, index) => ({
      kind,
      date: addDays(today, index - (cells.length - 1)),
    })) ?? null
  )
}

/** "Mon, 8 Dec" in the given locale. */
export const formatStripDate = (isoDate: string, locale: string): string => {
  const [year = NaN, month = NaN, day = NaN] = isoDate.split('-').map(Number)

  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(year, month - 1, day))
}

/** Maps API counts to bar rows, labelling each taxonomy slug via `label`. */
export const toBarItems = (
  counts: readonly InsightCount[],
  label: (slug: string) => string
): BarItem[] =>
  counts.map(({ slug, count }) => ({ key: slug, label: label(slug), count }))
