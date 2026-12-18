import { useCallback, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMealPlanDays } from '@carrot/shared/hooks/useMealPlanDays'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import { useTodayIso } from '@carrot/shared/hooks/useTodayIso'
import type { MealPlanEntry } from '@carrot/shared/types'
import { DAYS_PER_WEEK } from '../MealPlanPage/weekUtils'
import { homeWeek } from './helpers'

const DEFAULT_WEEK_START = 1

export interface HomeWeek {
  todayIso: string
  weekStartDay: number
  /** First day of the week that contains today. */
  weekStart: string
  dates: string[]
  entriesByDate: ReadonlyMap<string, MealPlanEntry[]>
  isLoading: boolean
  /** The first weekday is not known yet, so `dates` is only a guess. */
  datesPending: boolean
  hasError: boolean
  retry: () => void
}

/** The week that contains today (from the user's first weekday), live-synced with the plan. */
export const useHomeWeek = (): HomeWeek => {
  const qc = useQueryClient()
  const todayIso = useTodayIso()
  const { preferences, isLoading: preferencesLoading } = usePreferences()
  const weekStartDay = preferences?.week_start_day ?? DEFAULT_WEEK_START
  const { start, dates } = useMemo(
    () => homeWeek(todayIso, weekStartDay),
    [todayIso, weekStartDay]
  )
  const { entriesByDate, isLoading, error } = useMealPlanDays(
    start,
    DAYS_PER_WEEK
  )
  const retry = useCallback(
    () => void qc.invalidateQueries({ queryKey: ['mealPlan'] }),
    [qc]
  )

  return {
    todayIso,
    weekStartDay,
    weekStart: start,
    dates,
    entriesByDate,
    isLoading: isLoading || preferencesLoading,
    datesPending: preferencesLoading,
    hasError: Boolean(error),
    retry,
  }
}
