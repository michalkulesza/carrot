import {
  buildPosition,
  maxOrigin,
  placeVertically,
  type AnchorRect,
  type AnchoredPosition,
  type Size,
} from '../../utils/anchoredPlacement'

const ANCHOR_GAP = 8

export type PopoverPosition = AnchoredPosition

export type PopoverPlacement = 'below' | 'overlay'

/**
 * Opens below the anchor, left edges aligned; flips above / to the right edge when it would
 * overflow. 'overlay' puts the popover's top-left corner on the anchor's (e.g. the menu row that
 * opened it) and slides up / left only as far as needed to stay on screen.
 */
export const placePopover = (
  anchor: AnchorRect,
  size: Size,
  viewport: Size,
  placement: PopoverPlacement = 'below'
): PopoverPosition => {
  const { maxLeft, maxTop } = maxOrigin(size, viewport)
  const horizontal = anchor.left > maxLeft ? 'right' : 'left'
  if (placement === 'overlay')
    return buildPosition(
      anchor.left,
      anchor.top,
      size,
      viewport,
      horizontal,
      anchor.top > maxTop ? 'bottom' : 'top'
    )

  const { top, openUp } = placeVertically(
    anchor,
    ANCHOR_GAP,
    size.height,
    viewport.height
  )

  return buildPosition(
    horizontal === 'right' ? anchor.right - size.width : anchor.left,
    top,
    size,
    viewport,
    horizontal,
    openUp ? 'bottom' : 'top'
  )
}
