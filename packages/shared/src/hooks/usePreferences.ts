import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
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
    mutationFn: (data: Partial<UserPreferences>) => api.updatePreferences(data),
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ['preferences'] })
      const previous = qc.getQueryData<UserPreferences>(['preferences'])
      if (previous) qc.setQueryData<UserPreferences>(['preferences'], { ...previous, ...data })

      return { previous }
    },
    onSuccess: (updated) => {
      // A newer in-flight update's optimistic value must not be overwritten by this older response.
      if (qc.isMutating({ mutationKey: PREFERENCES_MUTATION_KEY }) === 1) qc.setQueryData(['preferences'], updated)
    },
    onError: (_error, _data, context) => {
      if (context?.previous) qc.setQueryData(['preferences'], context.previous)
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
  const pendingServingsRef = useRef<number | null>(null)
  const isSavingRef = useRef(false)

  useEffect(() => {
    if (pendingServingsRef.current !== null) return
    setSelectedServings(preferredServings ?? originalServings)
  }, [recipeId, originalServings, preferredServings])

  const savePendingServings = useCallback(async () => {
    if (!recipeId || isSavingRef.current || pendingServingsRef.current === null) return

    const servings = pendingServingsRef.current
    isSavingRef.current = true
    try {
      const updated = await api.updateRecipeServingPreference(recipeId, servings)
      queryClient.setQueryData(['preferences'], updated)
    } catch {} finally {
      isSavingRef.current = false
      if (pendingServingsRef.current !== servings) {
        void savePendingServings()
      } else {
        pendingServingsRef.current = null
      }
    }
  }, [api, queryClient, recipeId])

  const setServings = useCallback(
    (servings: number) => {
      setSelectedServings(servings)
      pendingServingsRef.current = servings
      void savePendingServings()
    },
    [savePendingServings],
  )

  return { selectedServings, setServings }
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
