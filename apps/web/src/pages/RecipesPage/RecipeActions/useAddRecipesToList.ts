import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut } from '@carrot/shared/types'
import { reportBulkFailure } from '../../../lib/reportBulkFailure'
import { buildShoppingItems } from './shoppingItems'

/** Adds all ingredients of the recipes (default servings) to the shopping list. Resolves true on success. */
export const useAddRecipesToList = () => {
  const { t } = useTranslation()
  const { addItems } = useShoppingList()
  const { preferences } = usePreferences()
  const unitSystem = preferences?.unit_system ?? 'metric'
  const running = useRef(false)
  const [adding, setAdding] = useState(false)

  const addRecipesToList = useCallback(
    async (recipes: readonly RecipeOut[], isBulk = false): Promise<boolean> => {
      if (running.current) return false
      const items = buildShoppingItems(recipes, unitSystem, () =>
        crypto.randomUUID()
      )
      if (items.length === 0) {
        toast.danger(t('recipes.noIngredientsToAdd'), { timeout: 3000 })

        return false
      }
      running.current = true
      setAdding(true)
      try {
        await addItems.mutateAsync(items)
        toast.success(t('recipes.addedToList', { count: items.length }), {
          timeout: 3000,
        })

        return true
      } catch {
        if (isBulk) reportBulkFailure('add_to_list', recipes.length)
        toast.danger(t('recipes.addToListFailed'), { timeout: 4000 })

        return false
      } finally {
        running.current = false
        setAdding(false)
      }
    },
    [addItems, t, unitSystem]
  )

  return { addRecipesToList, adding }
}
