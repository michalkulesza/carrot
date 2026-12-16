/** Id of the app's one `<main>`: the target of the skip link and of focus moves after navigation. */
export const MAIN_ID = 'main'

/** Moves focus to `<main id="main" tabIndex={-1}>` (a no-op on pages without it). */
export const focusMain = () =>
  document.getElementById(MAIN_ID)?.focus({ preventScroll: true })
