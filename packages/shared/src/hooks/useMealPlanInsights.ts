import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import { useMealPlanStream } from './useMealPlanStream'
import { useTodayIso } from './useTodayIso'

export const useMealPlanInsights = (
  householdId: string | null,
  enabled = true
) => {
  const api = useApiClient()
  useMealPlanStream(enabled)

  const todayIso = useTodayIso()

  const query = useQuery({
    queryKey: ['mealPlan', 'insights', householdId, todayIso],
    queryFn: () => api.getMealPlanInsights(todayIso),
    staleTime: 60_000,
    enabled,
  })

  return {
    insights: query.data ?? null,
    /** The client "today" the insights were requested for; the last strip cell is this date. */
    todayIso,
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
  }
}
