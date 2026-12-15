import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from 'react'
import { useQueryClient as useQC } from '@tanstack/react-query'
import type { HouseholdOut, InvitationOut } from '@carrot/shared/types'
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import { useInvitations } from '@carrot/shared/hooks/useInvitations'
import { useAuth } from './AuthContext'
import { mobileClient } from '../api/client'

interface HouseholdContextValue {
  households: HouseholdOut[]
  isLoadingHouseholds: boolean
  activeHouseholdId: string | null
  activeHousehold: HouseholdOut | null
  invitations: InvitationOut[]
  switchHousehold: (id: string | null) => Promise<void>
  refetchHouseholds: () => void
  refetchInvitations: () => void
}

const HouseholdContext = createContext<HouseholdContextValue | null>(null)

const GATE_INVITATIONS_POLL_MS = 10_000
const INVITATIONS_POLL_MS = 30_000

export const HouseholdProvider = ({ children }: { children: ReactNode }) => {
  const { user, refreshUser } = useAuth()
  const qc = useQC()

  const hasUser = user !== null
  const { households, isLoading: isLoadingHouseholds } = useHouseholds({ enabled: hasUser })
  const { invitations } = useInvitations(
    households.length === 0 ? GATE_INVITATIONS_POLL_MS : INVITATIONS_POLL_MS,
    { enabled: hasUser },
  )

  const activeHouseholdId = user?.active_household_id ?? null
  const activeHousehold =
    households.find((h) => h.id === activeHouseholdId) ?? null

  const refetchHouseholds = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['households'] })
  }, [qc])

  const refetchInvitations = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['invitations'] })
  }, [qc])

  // Invalidate all household-scoped data when the active household changes
  const userId = user?.id ?? null
  const prevScope = useRef({ userId, activeHouseholdId })
  useEffect(() => {
    const prev = prevScope.current
    prevScope.current = { userId, activeHouseholdId }
    if (prev.userId !== userId || prev.activeHouseholdId === activeHouseholdId) return
    void qc.invalidateQueries({ queryKey: ['recipes'] })
    void qc.invalidateQueries({ queryKey: ['recipes', 'stats'] })
    void qc.invalidateQueries({ queryKey: ['preferences'] })
    void qc.invalidateQueries({ queryKey: ['mealPlan'] })
    void qc.invalidateQueries({ queryKey: ['shopping-list'] })
  }, [userId, activeHouseholdId, qc])

  const switchHousehold = useCallback(async (id: string | null) => {
    await mobileClient.switchHousehold(id)
    await refreshUser()
  }, [refreshUser])

  return (
    <HouseholdContext.Provider
      value={{
        households,
        isLoadingHouseholds,
        activeHouseholdId,
        activeHousehold,
        invitations,
        switchHousehold,
        refetchHouseholds,
        refetchInvitations,
      }}
    >
      {children}
    </HouseholdContext.Provider>
  )
}

export const useHousehold = () => {
  const ctx = useContext(HouseholdContext)
  if (!ctx) throw new Error('useHousehold must be used within HouseholdProvider')
  return ctx
}

export const useHouseholdOptional = () => useContext(HouseholdContext)
