/** Focus indicator for buttons, links and rows: solid 2px `action` outline, offset from the element. */
export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action'

/**
 * Focus indicator for text inputs and textareas: a solid 2px `action` outline hugging the field
 * (3:1 against the surfaces). Replaces the faint `ring-action/30` tints; drop `focus:outline-none`
 * from the input when using it.
 */
export const FIELD_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-action'
