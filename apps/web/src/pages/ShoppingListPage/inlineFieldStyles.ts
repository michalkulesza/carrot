/**
 * Underline for the text inputs inside an aisle card (add an item, edit an item). They have no box
 * of their own, so the shared field ring would cut into the text. The negative margin cancels the
 * border's height, so rows do not move when the input appears; `outline-hidden` still shows an
 * outline in forced-colors mode.
 */
export const INLINE_FIELD =
  '-mb-0.5 border-b-2 border-input-border bg-transparent outline-hidden focus:border-action'
