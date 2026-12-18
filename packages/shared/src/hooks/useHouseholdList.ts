import { useCallback, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import type { HouseholdOut } from '../types'
import { getHouseholdMismatch, getHouseholdStatus, type HouseholdStatus } from '../utils/householdStatus'

const NO_HOUSEHOLDS: HouseholdOut[] = []

interface UseHouseholdListOptions {
  enabled?: boolean
  activeHouseholdId: string | null
  refreshUser: () => Promise<void>
}

interface HouseholdList {
  households: HouseholdOut[]
  status: HouseholdStatus
  retry: () => void
}

/**
 * The signed-in user's households, plus whether it is safe to say there are none. When the list and the active
 * household disagree, one of them is out of date, so both are fetched again once before anything is concluded.
 */
export const useHouseholdList = ({
  enabled = true,
  activeHouseholdId,
  refreshUser,
}: UseHouseholdListOptions): HouseholdList => {
  const api = useApiClient()
  const { data, isError, isFetching, isPaused, dataUpdatedAt, refetch } = useQuery({
    queryKey: ['households'],
    queryFn: api.listHouseholds,
    enabled,
  })
  const [mountedAt] = useState(() => Date.now())
  const [unresolvedMismatch, setUnresolvedMismatch] = useState<string | null>(null)
  const mismatch = enabled ? getHouseholdMismatch(data, activeHouseholdId) : null

  useEffect(() => {
    if (mismatch === unresolvedMismatch) return
    if (mismatch === null) {
      setUnresolvedMismatch(null)
      return
    }

    let cancelled = false
    const reconcile = async () => {
      await Promise.allSettled([refreshUser(), refetch()])
      if (!cancelled) setUnresolvedMismatch(mismatch)
    }
    void reconcile()

    return () => {
      cancelled = true
    }
  }, [mismatch, unresolvedMismatch, refreshUser, refetch])

  const retry = useCallback(() => {
    // Clearing a known mismatch makes the effect above fetch both sides again.
    if (unresolvedMismatch !== null) setUnresolvedMismatch(null)
    else void refetch()
  }, [unresolvedMismatch, refetch])

  return {
    households: data ?? NO_HOUSEHOLDS,
    status: getHouseholdStatus({
      households: data,
      activeHouseholdId,
      isError,
      isFetching,
      isPaused,
      isConfirmed: dataUpdatedAt >= mountedAt,
      mismatchUnresolved: mismatch !== null && mismatch === unresolvedMismatch,
    }),
    retry,
  }
}
