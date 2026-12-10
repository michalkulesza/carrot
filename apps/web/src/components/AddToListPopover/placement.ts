import type { ContextMenuAnchor } from '../ContextMenu/types'

export const POPOVER_WIDTH = 400
export const VIEWPORT_MARGIN = 8
const ANCHOR_GAP = 8

export interface PopoverPosition {
  left: number
  top: number
  origin: string
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

export type PopoverPlacement = 'below' | 'overlay'

/**
 * Opens below the anchor, left edges aligned; flips above / to the right edge when it would
 * overflow. 'overlay' puts the popover's top-left corner on the anchor's (e.g. the menu row that
 * opened it) and slides up / left only as far as needed to stay on screen.
 */
export const placePopover = (
  anchor: ContextMenuAnchor,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  placement: PopoverPlacement = 'below'
): PopoverPosition => {
  const maxLeft = viewport.width - size.width - VIEWPORT_MARGIN
  const maxTop = viewport.height - size.height - VIEWPORT_MARGIN
  if (placement === 'overlay') {
    const alignRight = anchor.left > maxLeft
    const openUp = anchor.top > maxTop

    return {
      left: clamp(anchor.left, VIEWPORT_MARGIN, maxLeft),
      top: clamp(anchor.top, VIEWPORT_MARGIN, maxTop),
      origin: `${alignRight ? 'right' : 'left'} ${openUp ? 'bottom' : 'top'}`,
    }
  }

  const alignRight = anchor.left > maxLeft
  const left = alignRight ? anchor.right - size.width : anchor.left

  let top = anchor.bottom + ANCHOR_GAP
  let openUp = false
  if (top > maxTop) {
    const above = anchor.top - ANCHOR_GAP - size.height
    if (above >= VIEWPORT_MARGIN) {
      top = above
      openUp = true
    }
  }

  return {
    left: clamp(left, VIEWPORT_MARGIN, maxLeft),
    top: clamp(top, VIEWPORT_MARGIN, maxTop),
    origin: `${alignRight ? 'right' : 'left'} ${openUp ? 'bottom' : 'top'}`,
  }
}
