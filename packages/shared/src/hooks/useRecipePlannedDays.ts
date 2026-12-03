import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import type { RecipePlannedDays } from '../types'
import { useTodayIso } from './useTodayIso'

const EMPTY_PLANNED_DAYS: RecipePlannedDays = Object.freeze({})

export const useRecipePlannedDays = (recipeIds: string[], householdId: string | null, enabled = true) => {
  const api = useApiClient()
  const todayIso = useTodayIso()
  const sortedIds = useMemo(() => [...new Set(recipeIds)].sort(), [recipeIds])

  const query = useQuery({
    queryKey: ['mealPlan', 'plannedDays', householdId, todayIso, sortedIds],
    queryFn: () => api.getRecipePlannedDays(sortedIds, todayIso),
    enabled: enabled && sortedIds.length > 0,
  })

  return {
    plannedDays: query.data ?? EMPTY_PLANNED_DAYS,
    isPending: query.isPending,
    error: query.error,
  }
}
