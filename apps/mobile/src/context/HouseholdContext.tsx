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
import { useHouseholdList } from '@carrot/shared/hooks/useHouseholdList'
import { useInvitations } from '@carrot/shared/hooks/useInvitations'
import { HOUSEHOLD_SCOPED_QUERY_KEYS } from '@carrot/shared/utils/householdScopedQueryKeys'
import { useAuth } from './AuthContext'
import { mobileClient } from '../api/client'

interface HouseholdContextValue {
  households: HouseholdOut[]
  isLoadingHouseholds: boolean
  isHouseholdsError: boolean
  /** Loaded, current and really empty: the only state that may offer to create or join a household. */
  hasNoHouseholds: boolean
  /** The list failed to load and there is no active household to fall back on. */
  isHouseholdsUnavailable: boolean
  retryHouseholds: () => void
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
  const activeHouseholdId = user?.active_household_id ?? null
  const {
    households,
    status: householdStatus,
    retry: retryHouseholds,
  } = useHouseholdList({ enabled: hasUser, activeHouseholdId, refreshUser })
  const isLoadingHouseholds = householdStatus === 'loading'
  const isHouseholdsError = householdStatus === 'error'
  const hasNoHouseholds = householdStatus === 'empty'
  const { invitations } = useInvitations(
    hasNoHouseholds ? GATE_INVITATIONS_POLL_MS : INVITATIONS_POLL_MS,
    { enabled: hasUser },
  )

  const activeHousehold =
    households.find((h) => h.id === activeHouseholdId) ?? null

  const refetchHouseholds = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['households'] })
  }, [qc])

  const refetchInvitations = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['invitations'] })
  }, [qc])

  // Reset all household-scoped data when the active household changes
  const userId = user?.id ?? null
  const prevScope = useRef({ userId, activeHouseholdId })
  useEffect(() => {
    const prev = prevScope.current
    prevScope.current = { userId, activeHouseholdId }
    if (prev.userId !== userId || prev.activeHouseholdId === activeHouseholdId) return
    // Reset (not just invalidate) so the previous household's data is dropped, in-flight fetches are cancelled
    // (no stale response from a rapid earlier switch can win) and screens show loading.
    for (const queryKey of HOUSEHOLD_SCOPED_QUERY_KEYS) {
      void qc.resetQueries({ queryKey })
    }
    mobileClient.restartLiveEvents()
    // Preferences are per-user: refresh only.
    void qc.invalidateQueries({ queryKey: ['preferences'] })
  }, [userId, activeHouseholdId, qc])

  // Latest call wins: requests run one at a time and a superseded queued request is skipped.
  const switchSeq = useRef(0)
  const switchChain = useRef<Promise<void>>(Promise.resolve())
  const switchHousehold = useCallback((id: string | null) => {
    const seq = ++switchSeq.current
    const run = switchChain.current.then(async () => {
      if (seq !== switchSeq.current) return
      await mobileClient.switchHousehold(id)
      if (seq !== switchSeq.current) return
      await refreshUser()
    })
    switchChain.current = run.catch(() => undefined)

    return run
  }, [refreshUser])

  return (
    <HouseholdContext.Provider
      value={{
        households,
        isLoadingHouseholds,
        isHouseholdsError,
        hasNoHouseholds,
        isHouseholdsUnavailable: isHouseholdsError && activeHouseholdId === null,
        retryHouseholds,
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
