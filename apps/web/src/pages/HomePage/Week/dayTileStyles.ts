/** Outer wrapper of one day tile. */
export const TILE_OUTER = 'group relative flex min-w-21 flex-1'
/** The tile surface's box; its colours differ between the real tile and its placeholder. */
export const TILE_FRAME = 'flex min-w-0 flex-1 flex-col gap-2 rounded-2xl p-2.5'
export const TILE_LABEL =
  'truncate text-label font-extrabold uppercase tracking-caps'
/** The 64px image area. */
export const TILE_ART = 'h-16 w-full rounded-xl'
export const TODAY_RING =
  'shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-action)_35%,transparent)]'
/** The strip scroller; the negative margin leaves room for the tiles' focus rings. */
export const WEEK_SCROLLER = '-m-1 flex flex-1 gap-2 overflow-x-auto p-1'
