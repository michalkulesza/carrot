import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { RecipeOut } from '@carrot/shared/types'
import { toggleFavourite } from '../../api/client'

/** Optimistic favourite toggle: shown straight away on tap, cleared once the recipe itself catches up. */
export const useRecipeFavourite = (
  recipe: RecipeOut | null,
  onUpdated?: (r: RecipeOut) => void
) => {
  const { t } = useTranslation()
  const [localFavourite, setLocalFavourite] = useState<boolean | null>(null)
  const pendingRef = useRef(false)

  // Drop the optimistic value once the recipe (or its favourite flag) changes underneath it.
  const recipeKey = `${recipe?.id}:${recipe?.is_favourite}`
  const [prevRecipeKey, setPrevRecipeKey] = useState(recipeKey)
  if (recipeKey !== prevRecipeKey) {
    setPrevRecipeKey(recipeKey)
    setLocalFavourite(null)
  }

  const handleToggleFavourite = async () => {
    if (!recipe || pendingRef.current) return
    pendingRef.current = true
    setLocalFavourite(!(localFavourite ?? recipe.is_favourite))
    try {
      const result = await toggleFavourite(recipe.id)
      setLocalFavourite(result.is_favourite)
      onUpdated?.({ ...recipe, is_favourite: result.is_favourite })
    } catch {
      setLocalFavourite(null)
      toast.danger(t('recipes.failedToSave'), { timeout: 3000 })
    } finally {
      pendingRef.current = false
    }
  }

  return { localFavourite, handleToggleFavourite }
}
