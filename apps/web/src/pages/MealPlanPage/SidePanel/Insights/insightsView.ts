import type { InsightCount } from '@carrot/shared/types'
import type { BarItem } from './BarList'

export type StripCell = 'r' | 'q' | 'n'

const STRIP_CELLS: ReadonlySet<string> = new Set(['r', 'q', 'n'])

/** Parses the API strip string; unknown characters are treated as "nothing". */
export const parseStrip = (strip: string | null): StripCell[] | null =>
  strip
    ? strip.split('').map((c) => (STRIP_CELLS.has(c) ? (c as StripCell) : 'n'))
    : null

/** Maps API counts to bar rows, labelling each taxonomy slug via `label`. */
export const toBarItems = (
  counts: readonly InsightCount[],
  label: (slug: string) => string
): BarItem[] =>
  counts.map(({ slug, count }) => ({ key: slug, label: label(slug), count }))
