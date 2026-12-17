import { useCallback, useEffect, useRef, useState } from 'react'
import type { RecipeOut } from '@carrot/shared/types'
import { toggleFavourite } from '../../api/client'

export const useFavouriteOverrides = (
  onRecipeUpdated: (r: RecipeOut) => void
) => {
  const [favouriteOverrides, setFavouriteOverrides] = useState<
    Map<string, boolean>
  >(new Map())

  // Read through a ref so the handler keeps one identity and memoized rows don't re-render per toggle.
  const overridesRef = useRef(favouriteOverrides)
  useEffect(() => {
    overridesRef.current = favouriteOverrides
  }, [favouriteOverrides])

  const clearOverride = useCallback((id: string) => {
    setFavouriteOverrides((prev) => {
      const next = new Map(prev)
      next.delete(id)

      return next
    })
  }, [])

  const handleToggleFavourite = useCallback(
    async (recipe: RecipeOut) => {
      const overrides = overridesRef.current
      const current = overrides.has(recipe.id)
        ? overrides.get(recipe.id)!
        : recipe.is_favourite
      setFavouriteOverrides((prev) => new Map(prev).set(recipe.id, !current))
      try {
        const result = await toggleFavourite(recipe.id)
        onRecipeUpdated({ ...recipe, is_favourite: result.is_favourite })
      } catch {
        // swallow — override is cleared below regardless of outcome
      } finally {
        clearOverride(recipe.id)
      }
    },
    [onRecipeUpdated, clearOverride]
  )

  return { favouriteOverrides, handleToggleFavourite }
}
