import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useQueryClient } from '@tanstack/react-query'
import type { RecipeOut } from '@carrot/shared/types'
import { toggleFavourite } from '../../api/client'

const MAX_FAVOURITE_TOGGLES = 3

export const useFavouriteOverrides = () => {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [favouriteOverrides, setFavouriteOverrides] = useState<
    Map<string, boolean>
  >(new Map())

  // Read through a ref so the handler keeps one identity and memoized rows don't re-render per toggle.
  const overridesRef = useRef(favouriteOverrides)
  useEffect(() => {
    overridesRef.current = favouriteOverrides
  }, [favouriteOverrides])

  // Per-recipe in-flight guard: taps while a request runs only update the desired final state.
  const desiredRef = useRef(new Map<string, boolean>())
  const inFlightRef = useRef(new Set<string>())

  const clearOverride = useCallback((id: string) => {
    setFavouriteOverrides((prev) => {
      const next = new Map(prev)
      next.delete(id)

      return next
    })
  }, [])

  // Writes only is_favourite so a stale recipe object never overwrites newer fields.
  const writeFavourite = useCallback(
    (id: string, isFavourite: boolean) => {
      const patch = (r: RecipeOut) =>
        r.id === id ? { ...r, is_favourite: isFavourite } : r
      qc.setQueryData<RecipeOut[]>(['recipes'], (old) => old?.map(patch))
      qc.setQueriesData<RecipeOut>(
        { queryKey: ['recipes', 'detail'] },
        (old) => (old ? patch(old) : old)
      )
    },
    [qc]
  )

  const handleToggleFavourite = useCallback(
    async (recipe: RecipeOut) => {
      const id = recipe.id
      const overrides = overridesRef.current
      const current = overrides.has(id)
        ? overrides.get(id)!
        : recipe.is_favourite
      const desired = !current
      desiredRef.current.set(id, desired)
      setFavouriteOverrides((prev) => new Map(prev).set(id, desired))
      if (inFlightRef.current.has(id)) return
      inFlightRef.current.add(id)
      try {
        let server = recipe.is_favourite
        let toggles = 0
        // The endpoint toggles, so repeat until the server matches the final desired state.
        while (server !== desiredRef.current.get(id)) {
          // Bounded: if the server still disagrees after the cap, throw so the catch shows favouriteFailed.
          if (toggles >= MAX_FAVOURITE_TOGGLES) {
            throw new Error('favourite toggle did not converge')
          }
          toggles += 1
          const result = await toggleFavourite(id)
          server = result.is_favourite
          writeFavourite(id, server)
        }
      } catch {
        toast.danger(t('common.favouriteFailed'), { timeout: 4000 })
      } finally {
        inFlightRef.current.delete(id)
        desiredRef.current.delete(id)
        clearOverride(id)
      }
    },
    [writeFavourite, clearOverride, t]
  )

  return { favouriteOverrides, handleToggleFavourite }
}
