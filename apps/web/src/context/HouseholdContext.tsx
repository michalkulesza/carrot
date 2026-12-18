import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { switchHousehold as apiSwitch } from '../api/client'
import { useHouseholdList } from '@carrot/shared/hooks/useHouseholdList'
import { useInvitations } from '@carrot/shared/hooks/useInvitations'
import { useAuth } from './useAuth'
import { HouseholdContext } from './useHousehold'

const GATE_INVITATIONS_POLL_MS = 10_000
const BELL_INVITATIONS_POLL_MS = 30_000

export const HouseholdProvider = ({ children }: { children: ReactNode }) => {
  const { user, refreshUser } = useAuth()
  const qc = useQueryClient()

  const activeHouseholdId = user?.active_household_id ?? null
  const {
    households,
    status: householdStatus,
    retry: retryHouseholds,
  } = useHouseholdList({ activeHouseholdId, refreshUser })
  const isLoadingHouseholds = householdStatus === 'loading'
  const isHouseholdsError = householdStatus === 'error'
  const hasNoHouseholds = householdStatus === 'empty'
  const { invitations } = useInvitations(
    hasNoHouseholds ? GATE_INVITATIONS_POLL_MS : BELL_INVITATIONS_POLL_MS
  )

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
      hasNoHouseholds,
      retryHouseholds,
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
      hasNoHouseholds,
      retryHouseholds,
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
