import {
  VIEWPORT_MARGIN,
  buildPosition,
  isPointAnchor,
  maxOrigin,
  placeVertically,
  type AnchoredPosition,
  type Size,
} from '../../utils/anchoredPlacement'
import type { ContextMenuAnchor, ContextMenuPlacement } from './types'

/** Clicking a menu's own trigger keeps it open so the trigger can toggle it; other menus' triggers count as outside. */
export const CONTEXT_MENU_TRIGGER_ATTRIBUTE = 'data-context-menu-trigger'

export const MENU_WIDTH = 240
const ANCHOR_GAP = 4
const SUBMENU_OVERLAP = 4
// Panel padding, so a submenu's first row lines up with the row that opened it.
const PANEL_PADDING = 6

export type PanelPosition = AnchoredPosition

const SIDE_GAP = 8

/** Sidebar placements for a button anchor; always stays inside the viewport. */
const placeBeside = (
  anchor: ContextMenuAnchor,
  size: Size,
  viewport: Size,
  placement: Exclude<ContextMenuPlacement, 'below-end'>
): PanelPosition => {
  if (placement === 'right-start')
    return buildPosition(
      anchor.right + SIDE_GAP,
      anchor.top,
      size,
      viewport,
      'left',
      'top'
    )

  const { maxTop } = maxOrigin(size, viewport)
  const above = anchor.top - SIDE_GAP - size.height
  const below = anchor.bottom + SIDE_GAP
  const openUp =
    placement === 'above-start'
      ? above >= VIEWPORT_MARGIN || below > maxTop
      : below > maxTop && above >= VIEWPORT_MARGIN

  return buildPosition(
    anchor.left,
    openUp ? above : below,
    size,
    viewport,
    'left',
    openUp ? 'bottom' : 'top'
  )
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
  const point = isPointAnchor(anchor)
  if (!point && placement !== 'below-end')
    return placeBeside(anchor, size, viewport, placement)

  let left = point ? anchor.left : anchor.right - size.width
  let openLeft = !point
  if (point && anchor.left + size.width > viewport.width - VIEWPORT_MARGIN) {
    left = anchor.left - size.width
    openLeft = true
  }

  const { top, openUp } = placeVertically(
    anchor,
    point ? 0 : ANCHOR_GAP,
    size.height,
    viewport.height
  )

  return buildPosition(
    left,
    top,
    size,
    viewport,
    openLeft ? 'right' : 'left',
    openUp ? 'bottom' : 'top'
  )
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

  return buildPosition(
    left,
    row.top - PANEL_PADDING,
    size,
    viewport,
    openLeft ? 'right' : 'left',
    'top'
  )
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
  if (isPointAnchor(anchor)) return false

  const x = (trigger.left + trigger.right) / 2
  const y = (trigger.top + trigger.bottom) / 2

  return (
    x >= anchor.left - TRIGGER_TOLERANCE &&
    x <= anchor.right + TRIGGER_TOLERANCE &&
    y >= anchor.top - TRIGGER_TOLERANCE &&
    y <= anchor.bottom + TRIGGER_TOLERANCE
  )
}
