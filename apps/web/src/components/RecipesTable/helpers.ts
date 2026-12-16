import type { SortDirection, SortKey } from '@carrot/shared/taxonomy'

export const MAX_VISIBLE_TAGS = 3

// Fixed tracks of the detail columns: [time, serves, kcal, macros, by]. The recipe column takes the rest.
const DETAIL_TRACKS = [90, 80, 80, 170, 70]
const DETAIL_COLUMN_GAP_PX = 12

/** Grid template shared by the header and every row's detail columns. */
export const DETAIL_COLUMNS = DETAIL_TRACKS.map((px) => `${px}px`).join(' ')

export const DETAIL_GRID_WIDTH_PX =
  DETAIL_TRACKS.reduce((sum, px) => sum + px, 0) +
  (DETAIL_TRACKS.length - 1) * DETAIL_COLUMN_GAP_PX
const PLAN_SLOT_PX = 64
const MENU_SLOT_PX = 30
const ROW_GAP_PX = 12
const ROW_PADDING_X_PX = 36

/** Full width of the detail block: leading gap, detail columns, plan slot. */
export const DETAIL_BLOCK_WIDTH_PX =
  ROW_GAP_PX + DETAIL_GRID_WIDTH_PX + ROW_GAP_PX + PLAN_SLOT_PX

/** Smallest width the recipe column keeps before the full list scrolls sideways. */
export const RECIPE_MIN_WIDTH_PX = 260

/** Width below which the full list scrolls horizontally. */
export const FULL_LIST_MIN_WIDTH_PX =
  RECIPE_MIN_WIDTH_PX +
  DETAIL_BLOCK_WIDTH_PX +
  ROW_GAP_PX +
  MENU_SLOT_PX +
  ROW_PADDING_X_PX

/** Literal class so Tailwind can see it; a test keeps it equal to FULL_LIST_MIN_WIDTH_PX. */
export const FULL_LIST_MIN_WIDTH_CLASS = 'min-w-[964px]'

/** Gap between the detail columns and the plan slot. */
export const PLAN_SLOT_CLASS = 'ml-3 flex w-16 justify-end'

/**
 * Classes of the clipped block holding the detail columns. Header and rows always render it; only its
 * max-width animates (0 in the compact list), so nothing inside ever reflows or mounts late.
 */
export const getDetailBlockClass = (compact: boolean): string =>
  `flex shrink-0 items-center overflow-hidden pl-3 transition-[max-width,opacity,padding] duration-500 ease-[cubic-bezier(.22,.8,.2,1)] motion-reduce:transition-none ${
    compact ? 'max-w-0 pl-0 opacity-0' : 'max-w-[626px] opacity-100'
  }`

/** The line under the title in the compact list: "35 min · 520 kcal · Tag, Tag". */
export const joinSubtitle = (
  parts: readonly (string | null | undefined | false)[]
): string => parts.filter((part): part is string => !!part).join(' · ')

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

/** The `aria-sort` value for a column header. */
export const getAriaSort = (
  direction: SortDirection | null
): 'ascending' | 'descending' | 'none' => {
  if (direction === null) return 'none'

  return direction === 'asc' ? 'ascending' : 'descending'
}

/**
 * A card or row has one real button (its title) and every other control beside it. Put this on
 * that primary button: its `::after` stretches over the nearest positioned ancestor, so a click
 * anywhere on the surface reaches the button, and the surface is not itself interactive.
 */
export const STRETCHED_HIT_AREA = 'after:absolute after:inset-0'

/** Lifts a secondary control (favourite, menu, tag) above the stretched hit area. */
export const ABOVE_HIT_AREA = 'relative z-10'

/**
 * Focus ring for a surface whose primary button (marked `data-primary-action`) has keyboard
 * focus. The ring is drawn on the surface, since the button itself is only the title.
 */
export const SURFACE_FOCUS_RING =
  'has-[[data-primary-action]:focus-visible]:outline-2 has-[[data-primary-action]:focus-visible]:outline-offset-2 has-[[data-primary-action]:focus-visible]:outline-action'

/** Reveals a hover-only control on touch screens, where nothing can be hovered. */
export const SHOW_ON_TOUCH = '[@media(hover:none)]:opacity-100'
