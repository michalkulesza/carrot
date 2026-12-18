export type HouseholdStatus = 'loading' | 'error' | 'empty' | 'ready'

interface HouseholdStatusInput {
  /** The last loaded list, or undefined when it never loaded. */
  households: readonly { id: string }[] | undefined
  activeHouseholdId: string | null
  isError: boolean
  isFetching: boolean
  /** The request waits for the network. */
  isPaused: boolean
  /** The list was loaded by this session, not restored from disk. */
  isConfirmed: boolean
  /** Refetching didn't settle the disagreement between the list and the active household. */
  mismatchUnresolved: boolean
}

/** The active household's id when the loaded list doesn't contain it, meaning the list or the user is out of date. */
export const getHouseholdMismatch = (
  households: readonly { id: string }[] | undefined,
  activeHouseholdId: string | null,
): string | null => {
  if (!households || activeHouseholdId === null) return null

  return households.some((household) => household.id === activeHouseholdId) ? null : activeHouseholdId
}

/** `empty` is the only state that may tell people they have no household. */
export const getHouseholdStatus = ({
  households,
  activeHouseholdId,
  isError,
  isFetching,
  isPaused,
  isConfirmed,
  mismatchUnresolved,
}: HouseholdStatusInput): HouseholdStatus => {
  if (households && households.length > 0) return 'ready'
  if (!households) return isPaused || (isError && !isFetching) ? 'error' : 'loading'
  if (activeHouseholdId !== null) return mismatchUnresolved ? 'error' : 'loading'
  if (isConfirmed) return 'empty'
  if (isPaused) return 'error'
  if (isFetching) return 'loading'

  return isError ? 'error' : 'empty'
}
