/** Cmd on Apple devices, Ctrl everywhere else. */
export const isApplePlatform = () =>
  /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)

/** The key-hint badge in the search field (fine pointers only). */
export const SHORTCUT_BADGE =
  'hidden shrink-0 rounded-md bg-control px-2 py-0.5 font-sans text-xs font-bold text-ink-secondary sm:pointer-fine:inline-block'
