import { useCallback, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useMealPlanDays } from '@carrot/shared/hooks/useMealPlanDays'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import { toISODate } from '@carrot/shared/utils/dateUtils'
import type { MealPlanEntry } from '@carrot/shared/types'

const DAYS_AHEAD = 7

/**
 * Planned dishes from today through the next 7 days (live-synced with the meal plan), plus a
 * "got everything" toggle. A second toggle on the same dish is ignored until the first one lands.
 */
export const useWeekMeals = () => {
  const { t } = useTranslation()
  const todayIso = toISODate(new Date())
  const { entriesByDate, isLoading, error } = useMealPlanDays(
    todayIso,
    DAYS_AHEAD
  )
  const { setShopped } = useMealPlanMutations()
  const inFlight = useRef(new Set<string>())

  const entries = useMemo<MealPlanEntry[]>(
    () => [...entriesByDate.values()].flat(),
    [entriesByDate]
  )

  const toggleShopped = useCallback(
    async (entry: MealPlanEntry) => {
      if (inFlight.current.has(entry.id)) return

      inFlight.current.add(entry.id)
      try {
        await setShopped.mutateAsync({
          id: entry.id,
          shopped: !entry.shopped_at,
        })
      } catch {
        toast.danger(t('shoppingList.changeNotSaved'), { timeout: 3000 })
      } finally {
        inFlight.current.delete(entry.id)
      }
    },
    [setShopped, t]
  )

  return { entries, todayIso, isLoading, error, toggleShopped }
}
