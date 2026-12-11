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

/** Tip value names whose values are taxonomy slugs, mapped to the taxonomy group. */
const SLUG_VALUE_GROUP: Record<string, 'protein' | 'carb'> = {
  protein: 'protein',
  carb: 'carb',
  otherCarb: 'carb',
}

/** Replaces slug-valued tip values with their translated taxonomy label. */
export const resolveTipValues = (
  values: Record<string, string | number>,
  label: (group: 'protein' | 'carb', slug: string) => string
): Record<string, string | number> =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => {
      const group = SLUG_VALUE_GROUP[name]

      return [
        name,
        group && typeof value === 'string' ? label(group, value) : value,
      ]
    })
  )
