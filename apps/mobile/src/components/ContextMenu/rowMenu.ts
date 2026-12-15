import type { ContextMenuRequest } from './types'

/** Placement shared by every menu opened from a list row: left-aligned to the row and touching its edge (below, or above when flipped). */
export const ROW_MENU = { anchorGap: 0, align: 'start' } as const satisfies Pick<ContextMenuRequest, 'anchorGap' | 'align'>
