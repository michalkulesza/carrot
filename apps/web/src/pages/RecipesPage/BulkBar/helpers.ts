/** Escape clears the selection unless a dialog/menu is open (it closes that first) or the key was already handled. */
export const shouldClearOnEscape = (
  e: Pick<KeyboardEvent, 'key' | 'defaultPrevented'>,
  doc: Pick<Document, 'querySelector'>
): boolean =>
  e.key === 'Escape' &&
  !e.defaultPrevented &&
  doc.querySelector('[role="dialog"], [role="menu"], [role="alertdialog"]') ===
    null
