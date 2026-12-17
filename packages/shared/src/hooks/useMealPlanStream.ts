import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import { MEAL_PLAN_MUTATION_KEY } from './useMealPlanMutations'

type MealPlanStreamApi = {
  subscribeMealPlan: (onChange: () => void) => () => void
}

const REFETCH_DEBOUNCE_MS = 300

const mealPlanChangeListeners = new Set<() => void>()
let stopMealPlanStream: (() => void) | null = null
let streamApi: MealPlanStreamApi | null = null

const startStream = (api: MealPlanStreamApi) => {
  streamApi = api
  stopMealPlanStream = api.subscribeMealPlan(() => {
    mealPlanChangeListeners.forEach((onChange) => onChange())
  })
}

const stopStream = () => {
  stopMealPlanStream?.()
  stopMealPlanStream = null
  streamApi = null
}

const subscribeToMealPlanChanges = (api: MealPlanStreamApi, listener: () => void) => {
  mealPlanChangeListeners.add(listener)
  // A different client (e.g. after a re-login) replaces the stream the first subscriber opened.
  if (stopMealPlanStream && streamApi !== api) stopStream()
  if (!stopMealPlanStream) startStream(api)

  return () => {
    mealPlanChangeListeners.delete(listener)
    if (mealPlanChangeListeners.size === 0) stopStream()
  }
}

/**
 * Refetches the meal plan shortly after a live event. While one of our own mutations is in flight the
 * refetch waits, so it can't overwrite an optimistic update with stale server data.
 */
const createDebouncedRefetch = (qc: QueryClient) => {
  let timer: ReturnType<typeof setTimeout> | null = null

  const run = () => {
    timer = null
    if (qc.isMutating({ mutationKey: MEAL_PLAN_MUTATION_KEY }) > 0) {
      timer = setTimeout(run, REFETCH_DEBOUNCE_MS)

      return
    }

    void qc.invalidateQueries({ queryKey: ['mealPlan'] })
  }

  return {
    trigger: () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(run, REFETCH_DEBOUNCE_MS)
    },
    cancel: () => {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}

export const useMealPlanStream = (enabled = true) => {
  const api = useApiClient()
  const qc = useQueryClient()

  useEffect(() => {
    if (!enabled) return

    const refetch = createDebouncedRefetch(qc)
    const unsubscribe = subscribeToMealPlanChanges(api, refetch.trigger)

    return () => {
      unsubscribe()
      refetch.cancel()
    }
  }, [api, qc, enabled])
}
