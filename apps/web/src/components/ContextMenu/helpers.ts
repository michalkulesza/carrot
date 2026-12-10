import type { ContextMenuAnchor, ContextMenuPlacement } from './types'

export const MENU_WIDTH = 240
const VIEWPORT_MARGIN = 8
const ANCHOR_GAP = 4
const SUBMENU_OVERLAP = 4
// Panel padding, so a submenu's first row lines up with the row that opened it.
const PANEL_PADDING = 6

interface Size {
  width: number
  height: number
}

export interface PanelPosition {
  left: number
  top: number
  /** CSS transform-origin so the open animation grows from the anchor's corner. */
  origin: string
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

const isPoint = (anchor: ContextMenuAnchor) =>
  anchor.left === anchor.right && anchor.top === anchor.bottom

const SIDE_GAP = 8

/** Sidebar placements for a button anchor; always stays inside the viewport. */
const placeBeside = (
  anchor: ContextMenuAnchor,
  size: Size,
  viewport: Size,
  placement: Exclude<ContextMenuPlacement, 'below-end'>
): PanelPosition => {
  const maxLeft = viewport.width - size.width - VIEWPORT_MARGIN
  const maxTop = viewport.height - size.height - VIEWPORT_MARGIN

  if (placement === 'right-start') {
    return {
      left: clamp(anchor.right + SIDE_GAP, VIEWPORT_MARGIN, maxLeft),
      top: clamp(anchor.top, VIEWPORT_MARGIN, maxTop),
      origin: 'left top',
    }
  }

  const above = anchor.top - SIDE_GAP - size.height
  const below = anchor.bottom + SIDE_GAP
  const openUp =
    placement === 'above-start'
      ? above >= VIEWPORT_MARGIN || below > maxTop
      : below > maxTop && above >= VIEWPORT_MARGIN

  return {
    left: clamp(anchor.left, VIEWPORT_MARGIN, maxLeft),
    top: clamp(openUp ? above : below, VIEWPORT_MARGIN, maxTop),
    origin: `left ${openUp ? 'bottom' : 'top'}`,
  }
}

/**
 * Root menu placement. A button anchor opens below it, right edges aligned; a point (right-click)
 * opens with its top-left corner at the cursor. Either flips up / left when it would overflow.
 * Other `placement`s (button anchors only) are for the sidebar: left edges aligned, above or
 * below the anchor, or beside it.
 */
export const placePanel = (
  anchor: ContextMenuAnchor,
  size: Size,
  viewport: Size,
  placement: ContextMenuPlacement = 'below-end'
): PanelPosition => {
  const point = isPoint(anchor)
  if (!point && placement !== 'below-end')
    return placeBeside(anchor, size, viewport, placement)

  const maxLeft = viewport.width - size.width - VIEWPORT_MARGIN
  const maxTop = viewport.height - size.height - VIEWPORT_MARGIN

  let left = point ? anchor.left : anchor.right - size.width
  let openLeft = !point
  if (point && anchor.left + size.width > viewport.width - VIEWPORT_MARGIN) {
    left = anchor.left - size.width
    openLeft = true
  }

  const gap = point ? 0 : ANCHOR_GAP
  let top = point ? anchor.top : anchor.bottom + gap
  let openUp = false
  if (top > maxTop) {
    const above = anchor.top - gap - size.height
    if (above >= VIEWPORT_MARGIN) {
      top = above
      openUp = true
    }
  }

  return {
    left: clamp(left, VIEWPORT_MARGIN, maxLeft),
    top: clamp(top, VIEWPORT_MARGIN, maxTop),
    origin: `${openLeft ? 'right' : 'left'} ${openUp ? 'bottom' : 'top'}`,
  }
}

/** Cascading submenu: opens to the right with a 4px overlap, flips left near the viewport edge. */
export const placeSubmenu = (
  parentPanel: ContextMenuAnchor,
  row: ContextMenuAnchor,
  size: Size,
  viewport: Size
): PanelPosition => {
  let left = parentPanel.right - SUBMENU_OVERLAP
  let openLeft = false
  if (left + size.width > viewport.width - VIEWPORT_MARGIN) {
    left = parentPanel.left - size.width + SUBMENU_OVERLAP
    openLeft = true
  }

  return {
    left: clamp(
      left,
      VIEWPORT_MARGIN,
      viewport.width - size.width - VIEWPORT_MARGIN
    ),
    top: clamp(
      row.top - PANEL_PADDING,
      VIEWPORT_MARGIN,
      viewport.height - size.height - VIEWPORT_MARGIN
    ),
    origin: `${openLeft ? 'right' : 'left'} top`,
  }
}

/** Next index when moving `delta` steps through `count` items, wrapping at both ends. */
export const wrapIndex = (current: number, delta: number, count: number) =>
  count === 0 ? -1 : (((current + delta) % count) + count) % count

/** Next option index inside an inline choice, stopping at the ends (no wrap). */
export const stepChoice = (current: number, delta: number, count: number) =>
  Math.min(Math.max(current + delta, 0), count - 1)

export const toAnchor = (rect: DOMRect): ContextMenuAnchor => ({
  left: rect.left,
  top: rect.top,
  right: rect.right,
  bottom: rect.bottom,
})

export const pointAnchor = (x: number, y: number): ContextMenuAnchor => ({
  left: x,
  top: y,
  right: x,
  bottom: y,
})

interface TriggerBox {
  left: number
  top: number
  right: number
  bottom: number
}

const TRIGGER_TOLERANCE = 1

/**
 * Whether a trigger element is the button this menu was anchored to: button anchors are the
 * trigger's own box, so the trigger's centre falls inside it. Point anchors (right-click) have no trigger.
 */
export const isOwnTrigger = (
  trigger: TriggerBox,
  anchor: ContextMenuAnchor
) => {
  if (isPoint(anchor)) return false

  const x = (trigger.left + trigger.right) / 2
  const y = (trigger.top + trigger.bottom) / 2

  return (
    x >= anchor.left - TRIGGER_TOLERANCE &&
    x <= anchor.right + TRIGGER_TOLERANCE &&
    y >= anchor.top - TRIGGER_TOLERANCE &&
    y <= anchor.bottom + TRIGGER_TOLERANCE
  )
}
