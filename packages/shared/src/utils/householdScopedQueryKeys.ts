/**
 * Query-key prefixes whose data belongs to the active household. Reset them on a household switch
 * so the previous household's data is dropped (and in-flight fetches cancelled) instead of staying
 * visible while refetching. `recipes` covers stats/detail, `shopping-list` covers buy-again.
 * Per-user keys (`preferences`, user) must only be invalidated, not reset.
 */
export const HOUSEHOLD_SCOPED_QUERY_KEYS = [
  ['recipes'],
  ['mealPlan'],
  ['shopping-list'],
  ['members'],
  ['household-members'],
  ['allergen-recheck-status'],
] as const
