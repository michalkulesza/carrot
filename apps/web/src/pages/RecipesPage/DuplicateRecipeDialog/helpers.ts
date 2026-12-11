import {
  buildPosition,
  maxOrigin,
  type AnchorRect,
  type AnchoredPosition,
  type Size,
} from '../../../utils/anchoredPlacement'

// The design lays the dialog over the row, starting just below its top edge.
const ANCHOR_OVERLAP = 15
const RIGHT_INSET = 14

export type DialogPosition = AnchoredPosition

/**
 * Where the dialog sits: right-aligned with the anchor (row or card) and overlapping its top
 * edge like the design; if it would run off the bottom it flips to end at the anchor's bottom.
 * Always kept inside the viewport.
 */
export const placeDuplicateDialog = (
  anchor: AnchorRect,
  size: Size,
  viewport: Size
): DialogPosition => {
  const { maxTop } = maxOrigin(size, viewport)
  const below = anchor.top + ANCHOR_OVERLAP
  const flip = below > maxTop

  return buildPosition(
    anchor.right - RIGHT_INSET - size.width,
    flip ? anchor.bottom - ANCHOR_OVERLAP - size.height : below,
    size,
    viewport,
    'right',
    flip ? 'bottom' : 'top'
  )
}

/** Fallback anchor when the row is not on screen: the viewport centre. */
export const centreAnchor = (viewport: Size): AnchorRect => {
  const x = viewport.width / 2
  const y = viewport.height / 2 - 120

  return { left: x, right: x, top: y, bottom: y }
}

/** Viewport rect of the row/card showing a recipe, or null when it is not rendered. */
export const findRecipeAnchor = (recipeId: string): AnchorRect | null => {
  const el = document.querySelector(
    `[data-recipe-id="${CSS.escape(recipeId)}"]`
  )
  if (!el) return null
  const { left, top, right, bottom } = el.getBoundingClientRect()

  return { left, top, right, bottom }
}

export const canSubmitDuplicate = (name: string, running: boolean): boolean =>
  !running && name.trim().length > 0
