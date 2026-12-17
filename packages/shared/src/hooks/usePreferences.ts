import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import { captureFieldChanges, revertFieldChanges } from '../utils/preferenceRollback'
import { createServingSaveQueue } from '../utils/servingSaveQueue'
import type { UserPreferencesUpdate } from '../api/preferences'
import type { UserPreferences } from '../types'

export const PREFERENCES_MUTATION_KEY = ['preferences', 'update']

interface UsePreferencesOptions {
  /** Pass false while signed out: preferences are only fetched for a signed-in user. */
  enabled?: boolean
}

export const usePreferences = ({ enabled = true }: UsePreferencesOptions = {}) => {
  const api = useApiClient()
  const qc = useQueryClient()

  const query = useQuery({ queryKey: ['preferences'], queryFn: api.getPreferences, enabled })

  const update = useMutation({
    mutationKey: PREFERENCES_MUTATION_KEY,
    mutationFn: (data: UserPreferencesUpdate) => api.updatePreferences(data),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ['preferences'] })
      const current = qc.getQueryData<UserPreferences>(['preferences'])
      // Only the fields this mutation touches are tracked, so a failure can't restore a stale whole-object snapshot.
      const changes = captureFieldChanges(current, data)
      if (current) qc.setQueryData<UserPreferences>(['preferences'], { ...current, ...data })

      return { changes }
    },
    onSuccess: (updated) => {
      // A newer in-flight update's optimistic value must not be overwritten by this older response.
      if (qc.isMutating({ mutationKey: PREFERENCES_MUTATION_KEY }) === 1) qc.setQueryData(['preferences'], updated)
    },
    onError: (_error, _data, context) => {
      const current = qc.getQueryData<UserPreferences>(['preferences'])
      if (!current || !context) return
      qc.setQueryData<UserPreferences>(['preferences'], revertFieldChanges(current, context.changes))
    },
  })

  return {
    preferences: query.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    update,
  }
}

export const useRecipeServingPreference = (
  recipeId: string | undefined,
  originalServings: number | null,
  onError?: (error: unknown) => void,
) => {
  const api = useApiClient()
  const queryClient = useQueryClient()
  const { preferences } = usePreferences()
  const preferredServings = recipeId
    ? preferences?.recipe_serving_overrides?.[recipeId]
    : undefined
  const [selectedServings, setSelectedServings] = useState<number | null>(
    preferredServings ?? originalServings,
  )
  const [error, setError] = useState<unknown>(null)
  const latestRef = useRef({ recipeId, originalServings, onError })
  latestRef.current = { recipeId, originalServings, onError }

  const queue = useMemo(
    () =>
      createServingSaveQueue({
        save: api.updateRecipeServingPreference,
        onSaved: (_recipeId, updated) => queryClient.setQueryData(['preferences'], updated),
        onFailed: (failedRecipeId, caught) => {
          const latest = latestRef.current
          if (latest.recipeId !== failedRecipeId) return
          // Roll back to the last saved value and surface the failure.
          const saved = queryClient.getQueryData<UserPreferences>(['preferences'])?.recipe_serving_overrides?.[failedRecipeId]
          setSelectedServings(saved ?? latest.originalServings)
          setError(caught)
          latest.onError?.(caught)
        },
      }),
    [api, queryClient],
  )

  // A pending save belongs to the recipe it was made for; drop it when the recipe changes or goes away.
  useEffect(() => {
    queue.clear()
    setError(null)
  }, [queue, recipeId])

  useEffect(() => {
    if (queue.hasPendingFor(recipeId)) return
    setSelectedServings(preferredServings ?? originalServings)
  }, [queue, recipeId, originalServings, preferredServings])

  const setServings = useCallback(
    (servings: number) => {
      setSelectedServings(servings)
      setError(null)
      const currentRecipeId = latestRef.current.recipeId
      if (currentRecipeId) queue.request(currentRecipeId, servings)
    },
    [queue],
  )

  return { selectedServings, setServings, error }
}

interface DishTypeTileVariables {
  dishType: string
  recipeId: string | null
}

export const useDishTypeTileOverrides = () => {
  const api = useApiClient()
  const qc = useQueryClient()
  const { preferences } = usePreferences()

  const mutation = useMutation({
    mutationFn: ({ dishType, recipeId }: DishTypeTileVariables) => api.updateDishTypeTile(dishType, recipeId),
    onMutate: async ({ dishType, recipeId }) => {
      await qc.cancelQueries({ queryKey: ['preferences'] })
      const previous = qc.getQueryData<UserPreferences>(['preferences'])
      if (previous) {
        const next = { ...previous.dish_type_tile_overrides }
        if (recipeId) next[dishType] = recipeId
        else delete next[dishType]
        qc.setQueryData<UserPreferences>(['preferences'], { ...previous, dish_type_tile_overrides: next })
      }

      return { previous }
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) qc.setQueryData(['preferences'], context.previous)
    },
    onSuccess: (updated) => qc.setQueryData(['preferences'], updated),
  })

  return {
    overrides: preferences?.dish_type_tile_overrides ?? EMPTY_OVERRIDES,
    setOverride: mutation.mutateAsync,
    isPending: mutation.isPending,
  }
}

const EMPTY_OVERRIDES: Record<string, string> = {}
