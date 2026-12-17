export interface FieldChange {
  key: string
  previous: unknown
  optimistic: unknown
}

const isSameValue = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

/** Records, per field an update touches, the value before and the optimistic value written. */
export const captureFieldChanges = (current: object | undefined, update: object): FieldChange[] =>
  Object.entries(update).map(([key, optimistic]) => ({
    key,
    previous: (current as Record<string, unknown> | undefined)?.[key],
    optimistic,
  }))

/**
 * Reverts only the fields whose current value is still the failed mutation's optimistic value;
 * a field a newer update has since changed is left alone. Returns `current` untouched if nothing reverts.
 */
export const revertFieldChanges = <T extends object>(current: T, changes: FieldChange[]): T => {
  const reverted: Record<string, unknown> = {}
  for (const { key, previous, optimistic } of changes) {
    if (isSameValue((current as Record<string, unknown>)[key], optimistic)) reverted[key] = previous
  }

  return Object.keys(reverted).length > 0 ? { ...current, ...reverted } : current
}
