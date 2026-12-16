// Arrow keys belong to these when focus is inside them (the cook container itself is a dialog).
const OWN_ARROW_KEYS =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="slider"], [role="textbox"], [role="combobox"], [role="spinbutton"], [role="radiogroup"], [role="tablist"]'

/** True when a key press should not step through cook mode (a modifier, a field, or another widget). */
export const leavesArrowKeysAlone = (
  event: KeyboardEvent,
  container: HTMLElement | null
) => {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey
  )
    return true
  const target = event.target
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target.matches('input, textarea, select'))
    return true
  const owner = target.closest(OWN_ARROW_KEYS)

  return owner !== null && owner !== container
}
