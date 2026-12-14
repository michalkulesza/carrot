import { MENU_ANCHOR_GAP, MENU_MARGIN } from './constants'
import type { ContextMenuAnchor } from './types'

export interface MenuPlacement {
  style: { left: number; top?: number; bottom?: number; width: number; maxHeight: number }
  origin: string
}

interface PlaceMenuArgs {
  anchor?: ContextMenuAnchor
  cornerAnchored?: boolean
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
  cornerAnchored = false,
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

  // Corner mode: no gap and no side margin, so the menu's corner sits exactly on the trigger's corner.
  const gap = cornerAnchored ? 0 : MENU_ANCHOR_GAP
  const sideMargin = cornerAnchored ? 0 : MENU_MARGIN
  const belowEdge = cornerAnchored ? anchor.y : anchor.y + anchor.height
  const aboveEdge = cornerAnchored ? anchor.y + anchor.height : anchor.y
  const spaceBelow = bottomLimit - (belowEdge + gap)
  const spaceAbove = aboveEdge - gap - topLimit
  const below = firstHeight <= spaceBelow || (firstHeight > spaceAbove && spaceBelow >= spaceAbove)
  const alignRight = anchor.x + anchor.width / 2 > viewport.width / 2
  const preferredLeft = alignRight ? anchor.x + anchor.width - menuWidth : anchor.x
  const left = clamp(preferredLeft, sideMargin, Math.max(sideMargin, viewport.width - sideMargin - menuWidth))
  const origin = `${below ? 'top' : 'bottom'} ${alignRight ? 'right' : 'left'}`

  if (below) {
    return {
      style: {
        left,
        top: belowEdge + gap,
        width: menuWidth,
        maxHeight: Math.max(spaceBelow, 0),
      },
      origin,
    }
  }

  return {
    style: {
      left,
      bottom: viewport.height - (aboveEdge - gap),
      width: menuWidth,
      maxHeight: Math.max(spaceAbove, 0),
    },
    origin,
  }
}
