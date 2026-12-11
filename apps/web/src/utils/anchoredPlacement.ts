import type { CSSProperties } from 'react'

/** Viewport rectangle of an anchor; a zero-size box is a point (e.g. the cursor). */
export interface AnchorRect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Size {
  width: number
  height: number
}

export interface AnchoredPosition {
  left: number
  top: number
  /** CSS transform-origin so the open animation grows from the anchor's corner. */
  origin: string
}

export const VIEWPORT_MARGIN = 8

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

export const isPointAnchor = (anchor: AnchorRect) =>
  anchor.left === anchor.right && anchor.top === anchor.bottom

/** Largest left/top that still keeps a box of `size` inside the viewport margin. */
export const maxOrigin = (size: Size, viewport: Size) => ({
  maxLeft: viewport.width - size.width - VIEWPORT_MARGIN,
  maxTop: viewport.height - size.height - VIEWPORT_MARGIN,
})

/** Clamps the wanted corner into the viewport and names the transform origin it grows from. */
export const buildPosition = (
  left: number,
  top: number,
  size: Size,
  viewport: Size,
  horizontal: 'left' | 'right',
  vertical: 'top' | 'bottom'
): AnchoredPosition => {
  const { maxLeft, maxTop } = maxOrigin(size, viewport)

  return {
    left: clamp(left, VIEWPORT_MARGIN, maxLeft),
    top: clamp(top, VIEWPORT_MARGIN, maxTop),
    origin: `${horizontal} ${vertical}`,
  }
}

/** Opens below the anchor (after `gap`), flipping above it only when that fits on screen. */
export const placeVertically = (
  anchor: AnchorRect,
  gap: number,
  height: number,
  viewportHeight: number
): { top: number; openUp: boolean } => {
  const below = anchor.bottom + gap
  if (below <= viewportHeight - height - VIEWPORT_MARGIN)
    return { top: below, openUp: false }

  const above = anchor.top - gap - height

  return above >= VIEWPORT_MARGIN
    ? { top: above, openUp: true }
    : { top: below, openUp: false }
}

/**
 * Inline position of an anchored `fixed` surface. Callers hide it with the `invisible` class
 * until a position exists, so it can be measured before it is shown.
 */
export const anchoredStyle = (
  position: AnchoredPosition | null
): CSSProperties => ({
  left: position?.left ?? 0,
  top: position?.top ?? 0,
  transformOrigin: position?.origin,
})
