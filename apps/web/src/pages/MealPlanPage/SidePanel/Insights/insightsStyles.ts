import type { StripCell } from './insightsView'

/** Shared by the real day strip and the loading placeholder, so both keep one look. */
// Each state differs by shape as well as colour: solid, diagonal stripes, hollow outline.
export const CELL_CLASS: Record<StripCell, string> = {
  r: 'bg-action',
  q: 'bg-[repeating-linear-gradient(135deg,var(--color-fat)_0_2px,transparent_2px_4px)] ring-1 ring-inset ring-fat',
  n: 'ring-1 ring-inset ring-input-border',
}

export const LEGEND: readonly StripCell[] = ['r', 'q', 'n']
export const LEGEND_KEY: Record<StripCell, string> = {
  r: 'mealPlan.panel.legend.recipe',
  q: 'mealPlan.panel.legend.quick',
  n: 'mealPlan.panel.legend.nothing',
}

export const LEGEND_LIST =
  'mt-2 flex flex-wrap gap-x-3 gap-y-1 text-label text-ink-secondary'
export const STRIP_CELL_HEIGHT = 'h-6'
export const SECTION_LABEL_CLASS =
  'text-label font-extrabold uppercase tracking-caps text-ink-tertiary'
export const BAR_LIST = 'mt-2.5 flex flex-col gap-2'
export const BAR_ROW = 'grid grid-cols-[92px_1fr_26px] items-center gap-2'
export const BAR_TRACK = 'h-2.5 rounded-[5px]'
