// TEMPORARY on-device drag diagnostics; remove with the [DragDebug] call sites.
export const dragDebug = (event: string, data: Record<string, unknown>) => {
  if (__DEV__) console.log('[DragDebug]', JSON.stringify({ event, t: Date.now() % 100000, ...data }))
}
