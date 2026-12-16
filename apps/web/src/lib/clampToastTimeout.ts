/** Plain toasts stay at least this long (WCAG 2.2.1: enough time to read). */
export const MIN_TOAST_MS = 6000
/** Toasts that carry an action (Undo, Retry) stay longer: the user has to reach it. */
export const MIN_ACTION_TOAST_MS = 10000

/**
 * The timeout to use for a toast. 0 (or less) means "stay until dismissed" and is kept;
 * anything shorter than the minimum is raised to it.
 */
export const clampToastTimeout = (
  timeout: number | undefined,
  hasAction: boolean
): number => {
  const minimum = hasAction ? MIN_ACTION_TOAST_MS : MIN_TOAST_MS
  if (timeout === undefined) return minimum
  if (timeout <= 0) return timeout

  return Math.max(timeout, minimum)
}
