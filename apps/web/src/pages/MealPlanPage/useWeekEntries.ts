import { useCallback, useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'
import type { MealPlanEntry } from '@carrot/shared/types'
import { useMealPlan } from '@carrot/shared/hooks/useMealPlan'
import {
  DAYS_PER_WEEK,
  VISIBLE_WEEKS,
  addDays,
  monthsTouched,
} from './weekUtils'

const NO_ENTRIES: MealPlanEntry[] = []

/** Entries for the two visible weeks, merged from the (up to two) months they touch. */
export const useWeekEntries = (start: string) => {
  const [firstMonth, lastMonth] = monthsTouched(start)
  const first = useMealPlan(firstMonth, true, true)
  const last = useMealPlan(lastMonth, true, true)
  const api = useApiClient()
  const queryClient = useQueryClient()

  // Warm the months a Previous/Next click would need so week navigation is instant.
  useEffect(() => {
    const neighbours = new Set([
      monthsTouched(addDays(start, -DAYS_PER_WEEK))[0],
      monthsTouched(addDays(start, DAYS_PER_WEEK))[1],
    ])
    for (const month of neighbours) {
      void queryClient.prefetchQuery({
        queryKey: ['mealPlan', month],
        queryFn: () => api.listMealPlan(month),
      })
    }
  }, [start, api, queryClient])
  const end = addDays(start, DAYS_PER_WEEK * VISIBLE_WEEKS - 1)

  const entries = useMemo(() => {
    const seen = new Set<string>()
    const merged: MealPlanEntry[] = []
    for (const entry of [...first.entries, ...last.entries]) {
      if (seen.has(entry.id) || entry.date < start || entry.date > end) continue

      seen.add(entry.id)
      merged.push(entry)
    }

    // The month hooks hand out a fresh [] on every render while loading; a stable empty array keeps
    // the page's render-phase day grouping from looping.
    return merged.length === 0 ? NO_ENTRIES : merged
  }, [first.entries, last.entries, start, end])

  // A failed load with nothing cached must not look like an empty plan (users would re-add dishes).
  const loadFailed = Boolean(first.error ?? last.error) && entries.length === 0
  const retry = useCallback(
    () =>
      void queryClient.refetchQueries({
        queryKey: ['mealPlan'],
        type: 'active',
      }),
    [queryClient]
  )

  return {
    entries,
    isLoading: first.isLoading || last.isLoading,
    loadFailed,
    retry,
  }
}
