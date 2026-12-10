import type { ContextMenuAnchor } from '../../../components/ContextMenu/types'

export const DIALOG_WIDTH = 380
const VIEWPORT_MARGIN = 8
// The design lays the dialog over the row, starting just below its top edge.
const ANCHOR_OVERLAP = 15
const RIGHT_INSET = 14

interface Size {
  width: number
  height: number
}

export interface DialogPosition {
  left: number
  top: number
  /** CSS transform-origin so the open animation grows from the row. */
  origin: string
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

/**
 * Where the dialog sits: right-aligned with the anchor (row or card) and overlapping its top
 * edge like the design; if it would run off the bottom it flips to end at the anchor's bottom.
 * Always kept inside the viewport.
 */
export const placeDuplicateDialog = (
  anchor: ContextMenuAnchor,
  size: Size,
  viewport: Size
): DialogPosition => {
  const maxLeft = viewport.width - size.width - VIEWPORT_MARGIN
  const maxTop = viewport.height - size.height - VIEWPORT_MARGIN
  const below = anchor.top + ANCHOR_OVERLAP
  const flip = below > maxTop
  const top = flip ? anchor.bottom - ANCHOR_OVERLAP - size.height : below

  return {
    left: clamp(
      anchor.right - RIGHT_INSET - size.width,
      VIEWPORT_MARGIN,
      maxLeft
    ),
    top: clamp(top, VIEWPORT_MARGIN, maxTop),
    origin: `right ${flip ? 'bottom' : 'top'}`,
  }
}

/** Fallback anchor when the row is not on screen: the viewport centre. */
export const centreAnchor = (viewport: Size): ContextMenuAnchor => {
  const x = viewport.width / 2
  const y = viewport.height / 2 - 120

  return { left: x, right: x, top: y, bottom: y }
}

/** Viewport rect of the row/card showing a recipe, or null when it is not rendered. */
export const findRecipeAnchor = (
  recipeId: string
): ContextMenuAnchor | null => {
  const el = document.querySelector(
    `[data-recipe-id="${CSS.escape(recipeId)}"]`
  )
  if (!el) return null
  const { left, top, right, bottom } = el.getBoundingClientRect()

  return { left, top, right, bottom }
}

export const canSubmitDuplicate = (name: string, running: boolean): boolean =>
  !running && name.trim().length > 0
