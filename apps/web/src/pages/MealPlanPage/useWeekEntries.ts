import { useMemo } from 'react'
import type { MealPlanEntry } from '@carrot/shared/types'
import { useMealPlan } from '@carrot/shared/hooks/useMealPlan'
import {
  DAYS_PER_WEEK,
  VISIBLE_WEEKS,
  addDays,
  monthsTouched,
} from './weekUtils'

/** Entries for the two visible weeks, merged from the (up to two) months they touch. */
export const useWeekEntries = (start: string) => {
  const [firstMonth, lastMonth] = monthsTouched(start)
  const first = useMealPlan(firstMonth)
  const last = useMealPlan(lastMonth)
  const end = addDays(start, DAYS_PER_WEEK * VISIBLE_WEEKS - 1)

  const entries = useMemo(() => {
    const seen = new Set<string>()
    const merged: MealPlanEntry[] = []
    for (const entry of [...first.entries, ...last.entries]) {
      if (seen.has(entry.id) || entry.date < start || entry.date > end) continue

      seen.add(entry.id)
      merged.push(entry)
    }

    return merged
  }, [first.entries, last.entries, start, end])

  return { entries, isLoading: first.isLoading || last.isLoading }
}
