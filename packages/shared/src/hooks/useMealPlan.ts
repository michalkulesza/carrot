import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import { useMealPlanStream } from './useMealPlanStream'

/** `keepPrevious` keeps showing the last month's entries while a new month loads (no spinner). */
export const useMealPlan = (
  month: string,
  enabled = true,
  keepPrevious = false
) => {
  const api = useApiClient()

  useMealPlanStream()

  const query = useQuery({
    queryKey: ['mealPlan', month],
    queryFn: () => api.listMealPlan(month),
    enabled: !!month && enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
  })

  return {
    entries: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
  }
}
