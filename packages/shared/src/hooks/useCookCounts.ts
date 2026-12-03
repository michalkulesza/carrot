import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import { useMealPlanStream } from './useMealPlanStream'
import type { CookCounts } from '../types'
import { useTodayIso } from './useTodayIso'

const EMPTY_COUNTS: CookCounts = Object.freeze({})

export const useCookCounts = (householdId: string | null, enabled = true) => {
  const api = useApiClient()
  useMealPlanStream(enabled)

  const todayIso = useTodayIso()

  const query = useQuery({
    queryKey: ['mealPlan', 'cookCounts', householdId, todayIso],
    queryFn: () => api.getCookCounts(todayIso),
    enabled,
  })

  useEffect(() => {
    if (query.error) console.warn('Failed to load cook counts', query.error)
  }, [query.error])

  return {
    counts: query.data ?? EMPTY_COUNTS,
    isPending: query.isPending,
    error: query.error,
  }
}
