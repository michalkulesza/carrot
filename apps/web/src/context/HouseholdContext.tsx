import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { switchHousehold as apiSwitch } from '../api/client'
import type { HouseholdOut, InvitationOut } from '@carrot/shared/types'
import { useHouseholds } from '@carrot/shared/hooks/useHouseholds'
import { useInvitations } from '@carrot/shared/hooks/useInvitations'
import { useAuth } from './AuthContext'

interface HouseholdContextValue {
  households: HouseholdOut[]
  isLoadingHouseholds: boolean
  isHouseholdsError: boolean
  activeHouseholdId: string | null
  activeHousehold: HouseholdOut | null
  invitations: InvitationOut[]
  switchHousehold: (id: string | null) => Promise<void>
  isSwitching: boolean
  refetchHouseholds: () => void
  refetchInvitations: () => void
}

const HouseholdContext = createContext<HouseholdContextValue | null>(null)

const GATE_INVITATIONS_POLL_MS = 10_000
const BELL_INVITATIONS_POLL_MS = 30_000

export const HouseholdProvider = ({ children }: { children: ReactNode }) => {
  const { user, refreshUser } = useAuth()
  const qc = useQueryClient()

  const {
    households,
    isLoading: isLoadingHouseholds,
    error: householdsError,
  } = useHouseholds()
  const isHouseholdsError = householdsError !== null
  const { invitations } = useInvitations(
    households.length === 0
      ? GATE_INVITATIONS_POLL_MS
      : BELL_INVITATIONS_POLL_MS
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

  // Latest click wins: requests run one at a time, and a request superseded while
  // queued is skipped, so the server can never end on an earlier choice.
  const switchSeq = useRef(0)
  const switchChain = useRef<Promise<void>>(Promise.resolve())
  const [pendingSwitches, setPendingSwitches] = useState(0)

  const switchHousehold = useCallback(
    (id: string | null) => {
      const seq = ++switchSeq.current
      setPendingSwitches((n) => n + 1)
      const run = switchChain.current.then(async () => {
        if (seq !== switchSeq.current) return
        await apiSwitch(id)
        if (seq !== switchSeq.current) return
        await refreshUser()
      })
      switchChain.current = run.catch(() => undefined)

      return run.finally(() => setPendingSwitches((n) => n - 1))
    },
    [refreshUser]
  )
  const isSwitching = pendingSwitches > 0

  const value = useMemo(
    () => ({
      households,
      isLoadingHouseholds,
      isHouseholdsError,
      activeHouseholdId,
      activeHousehold,
      invitations,
      switchHousehold,
      isSwitching,
      refetchHouseholds,
      refetchInvitations,
    }),
    [
      households,
      isLoadingHouseholds,
      isHouseholdsError,
      activeHouseholdId,
      activeHousehold,
      invitations,
      switchHousehold,
      isSwitching,
      refetchHouseholds,
      refetchInvitations,
    ]
  )

  return (
    <HouseholdContext.Provider value={value}>
      {children}
    </HouseholdContext.Provider>
  )
}

export const useHousehold = () => {
  const ctx = useContext(HouseholdContext)
  if (!ctx)
    throw new Error('useHousehold must be used within HouseholdProvider')

  return ctx
}
