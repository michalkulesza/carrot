const OVERLAY_SELECTOR = '[role="dialog"], [role="menu"], [role="alertdialog"]'

const isHiddenOverlay = (el: Element): boolean =>
  el.closest('[hidden], [aria-hidden="true"], [inert]') !== null

/** True when a menu/dialog is actually open; mounted-but-hidden wrappers do not count. */
export const hasOpenOverlay = (doc: Pick<Document, 'querySelectorAll'>) =>
  Array.from(doc.querySelectorAll(OVERLAY_SELECTOR)).some(
    (el) => !isHiddenOverlay(el)
  )

/**
 * Escape clears the selection only when nothing else should take it first: an open menu/dialog,
 * the recipe preview, or a handler that already marked the key as handled (one layer per press).
 */
export const shouldClearOnEscape = (
  e: Pick<KeyboardEvent, 'key' | 'defaultPrevented'>,
  doc: Pick<Document, 'querySelectorAll'>,
  previewOpen: boolean
): boolean =>
  e.key === 'Escape' &&
  !e.defaultPrevented &&
  !previewOpen &&
  !hasOpenOverlay(doc)
