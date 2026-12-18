import { createContext, useContext } from 'react'
import type { HouseholdOut, InvitationOut } from '@carrot/shared/types'

export interface HouseholdContextValue {
  households: HouseholdOut[]
  isLoadingHouseholds: boolean
  isHouseholdsError: boolean
  /** Loaded, current and really empty: the only state that may say there is no household. */
  hasNoHouseholds: boolean
  retryHouseholds: () => void
  activeHouseholdId: string | null
  activeHousehold: HouseholdOut | null
  invitations: InvitationOut[]
  switchHousehold: (id: string | null) => Promise<void>
  isSwitching: boolean
  refetchHouseholds: () => void
  refetchInvitations: () => void
}

export const HouseholdContext = createContext<HouseholdContextValue | null>(
  null
)

export const useHousehold = () => {
  const ctx = useContext(HouseholdContext)
  if (!ctx)
    throw new Error('useHousehold must be used within HouseholdProvider')

  return ctx
}
