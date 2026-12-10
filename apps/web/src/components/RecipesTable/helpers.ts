import type { SortDirection, SortKey } from '@carrot/shared/taxonomy'

export const MAX_VISIBLE_TAGS = 3

// Fixed tracks: [recipe (flexible min), time, serves, kcal, macros, by, actions].
const FULL_TRACKS = [260, 90, 80, 80, 170, 70, 96]
const COMPACT_TRACKS = [200, 80, 60, 40]
const TABLE_COLUMN_GAP_PX = 12
const TABLE_PADDING_X_PX = 36

const getTracks = (compact: boolean): number[] =>
  compact ? COMPACT_TRACKS : FULL_TRACKS

export const getTableColumns = (compact: boolean): string =>
  getTracks(compact)
    .map((px, index) => (index === 0 ? `minmax(${px}px,1fr)` : `${px}px`))
    .join(' ')

export const getTableMinWidth = (compact: boolean): number => {
  const tracks = getTracks(compact)

  return (
    tracks.reduce((sum, px) => sum + px, 0) +
    (tracks.length - 1) * TABLE_COLUMN_GAP_PX +
    TABLE_PADDING_X_PX
  )
}

export const formatMacroValue = (value: number | null): string =>
  value == null ? '—' : String(Math.round(value))

export const splitVisibleTags = <T>(
  tags: readonly T[],
  max: number = MAX_VISIBLE_TAGS
): { visible: T[]; hiddenCount: number } => ({
  visible: tags.slice(0, max),
  hiddenCount: Math.max(0, tags.length - max),
})

// Atwater factors: kcal per gram.
const KCAL_PER_GRAM_PROTEIN = 4
const KCAL_PER_GRAM_FAT = 9
const KCAL_PER_GRAM_CARBS = 4

export interface MacroShares {
  protein: number
  fat: number
  carbs: number
}

const toPercent = (part: number, total: number): number =>
  Math.round((part / total) * 1000) / 10

/** Each macro's share of the serving's energy, as percentages (one decimal), for the stacked bar. */
export const getMacroShares = (
  protein: number | null,
  fat: number | null,
  carbs: number | null
): MacroShares | null => {
  const proteinKcal = Math.max(0, protein ?? 0) * KCAL_PER_GRAM_PROTEIN
  const fatKcal = Math.max(0, fat ?? 0) * KCAL_PER_GRAM_FAT
  const carbsKcal = Math.max(0, carbs ?? 0) * KCAL_PER_GRAM_CARBS
  const total = proteinKcal + fatKcal + carbsKcal
  if (total <= 0) return null

  return {
    protein: toPercent(proteinKcal, total),
    fat: toPercent(fatKcal, total),
    carbs: toPercent(carbsKcal, total),
  }
}

export type SortableColumn = 'recipe' | 'time' | 'kcal'

export const COLUMN_SORT_KEYS: Record<SortableColumn, SortKey> = {
  recipe: 'name',
  time: 'time',
  kcal: 'kcal',
}

/** The direction a column header shows, or null when the table isn't sorted by that column. */
export const getColumnSortDirection = (
  column: SortableColumn,
  sortKey: SortKey,
  sortDir: SortDirection
): SortDirection | null =>
  COLUMN_SORT_KEYS[column] === sortKey ? sortDir : null
