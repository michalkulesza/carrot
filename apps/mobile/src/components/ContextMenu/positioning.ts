import { MENU_ANCHOR_GAP, MENU_MARGIN } from './constants'
import type { ContextMenuAnchor } from './types'

export interface MenuPlacement {
  style: { left: number; top?: number; bottom?: number; width: number; maxHeight: number }
  origin: string
}

interface PlaceMenuArgs {
  anchor?: ContextMenuAnchor
  width: number
  /** Natural height of the first page; decides the side of the anchor so later pages never flip it. */
  firstHeight: number
  height: number
  viewport: { width: number; height: number }
  insetTop: number
  insetBottom: number
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

export const placeMenu = ({
  anchor,
  width,
  firstHeight,
  height,
  viewport,
  insetTop,
  insetBottom,
}: PlaceMenuArgs): MenuPlacement => {
  const menuWidth = Math.min(width, viewport.width - MENU_MARGIN * 2)
  const topLimit = insetTop + MENU_MARGIN
  const bottomLimit = viewport.height - insetBottom - MENU_MARGIN
  const available = bottomLimit - topLimit

  if (!anchor) {
    const shown = Math.min(height, available)

    return {
      style: {
        left: (viewport.width - menuWidth) / 2,
        top: topLimit + (available - shown) / 2,
        width: menuWidth,
        maxHeight: available,
      },
      origin: 'center',
    }
  }

  const spaceBelow = bottomLimit - (anchor.y + anchor.height + MENU_ANCHOR_GAP)
  const spaceAbove = anchor.y - MENU_ANCHOR_GAP - topLimit
  const below = firstHeight <= spaceBelow || (firstHeight > spaceAbove && spaceBelow >= spaceAbove)
  const alignRight = anchor.x + anchor.width / 2 > viewport.width / 2
  const preferredLeft = alignRight ? anchor.x + anchor.width - menuWidth : anchor.x
  const left = clamp(preferredLeft, MENU_MARGIN, Math.max(MENU_MARGIN, viewport.width - MENU_MARGIN - menuWidth))
  const origin = `${below ? 'top' : 'bottom'} ${alignRight ? 'right' : 'left'}`

  if (below) {
    return {
      style: {
        left,
        top: anchor.y + anchor.height + MENU_ANCHOR_GAP,
        width: menuWidth,
        maxHeight: Math.max(spaceBelow, 0),
      },
      origin,
    }
  }

  return {
    style: {
      left,
      bottom: viewport.height - (anchor.y - MENU_ANCHOR_GAP),
      width: menuWidth,
      maxHeight: Math.max(spaceAbove, 0),
    },
    origin,
  }
}
