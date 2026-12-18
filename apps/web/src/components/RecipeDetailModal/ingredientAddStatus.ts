export type IngredientAddStatus = 'pending' | 'added'

export type IngredientAddStatuses = ReadonlyMap<string, IngredientAddStatus>

/** The keys no request has claimed yet; a second claim of the same keys gets nothing back. */
export const unclaimedKeys = (
  statuses: IngredientAddStatuses,
  keys: readonly string[]
): string[] => keys.filter((key) => !statuses.has(key))

export const withStatus = (
  statuses: IngredientAddStatuses,
  keys: readonly string[],
  status: IngredientAddStatus
): Map<string, IngredientAddStatus> => {
  const next = new Map(statuses)
  keys.forEach((key) => next.set(key, status))

  return next
}

export const withoutKeys = (
  statuses: IngredientAddStatuses,
  keys: readonly string[]
): Map<string, IngredientAddStatus> => {
  const next = new Map(statuses)
  keys.forEach((key) => next.delete(key))

  return next
}
