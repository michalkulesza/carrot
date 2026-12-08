import { MENU_ANCHOR_GAP, MENU_BLOCK_GAP, MENU_MARGIN, MENU_ROW_HEIGHT, MENU_WIDTH } from './constants'
import type { ContextMenuAnchor } from './types'

export const estimateMenuHeight = (rowCount: number, blockCount: number) =>
  rowCount * MENU_ROW_HEIGHT + Math.max(0, blockCount - 1) * MENU_BLOCK_GAP

export const placeMenu = ({
  anchor,
  menuHeight,
  viewport,
  insetTop,
  insetBottom,
}: {
  anchor: ContextMenuAnchor
  menuHeight: number
  viewport: { width: number; height: number }
  insetTop: number
  insetBottom: number
}) => {
  const below = anchor.y + anchor.height + MENU_ANCHOR_GAP
  const fitsBelow = below + menuHeight <= viewport.height - insetBottom
  const maxTop = Math.max(insetTop, viewport.height - insetBottom - menuHeight)
  const top = fitsBelow ? below : Math.min(Math.max(insetTop, anchor.y - MENU_ANCHOR_GAP - menuHeight), maxTop)
  const left = Math.min(Math.max(anchor.x, MENU_MARGIN), viewport.width - MENU_MARGIN - MENU_WIDTH)

  return { top, left, transformOrigin: fitsBelow ? 'top left' : 'bottom left' } as const
}
