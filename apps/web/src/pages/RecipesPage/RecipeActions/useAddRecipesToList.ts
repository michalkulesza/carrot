import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import type { RecipeOut, ShoppingListItemInput } from '@carrot/shared/types'
import { buildShoppingItems } from './shoppingItems'
import { runBulk } from './runBulk'

/** Adds all ingredients of the recipes (default servings) to the shopping list. Resolves true on success. */
export const useAddRecipesToList = () => {
  const { t } = useTranslation()
  const { addItems } = useShoppingList()
  const { preferences } = usePreferences()
  const unitSystem = preferences?.unit_system ?? 'metric'
  const servingOverrides = preferences?.recipe_serving_overrides
  const running = useRef(false)
  const attemptRef = useRef<{
    signature: string
    items: ShoppingListItemInput[]
  } | null>(null)
  const [adding, setAdding] = useState(false)

  const addRecipesToList = useCallback(
    async (recipes: readonly RecipeOut[], isBulk = false): Promise<boolean> => {
      if (running.current) return false
      const built = buildShoppingItems(
        recipes,
        unitSystem,
        () => createUuid(),
        servingOverrides
      )
      if (built.length === 0) {
        toast.danger(t('recipes.noIngredientsToAdd'), { timeout: 3000 })

        return false
      }
      // A retry of the same attempt re-sends the same client ids so items the
      // failed request already saved are not duplicated.
      const signature = built
        .map((item) => `${item.category}|${item.text}`)
        .join('\n')
      const items =
        attemptRef.current?.signature === signature
          ? attemptRef.current.items
          : built
      attemptRef.current = { signature, items }
      running.current = true
      setAdding(true)
      try {
        return await runBulk({
          run: async () => {
            await addItems.mutateAsync(items)
            attemptRef.current = null
            toast.success(t('recipes.addedToList', { count: items.length }), {
              timeout: 3000,
            })
          },
          failureMessage: t('recipes.addToListFailed'),
          failureTimeoutMs: 4000,
          report: isBulk
            ? { action: 'add_to_list', total: recipes.length }
            : undefined,
        })
      } finally {
        running.current = false
        setAdding(false)
      }
    },
    [addItems, t, unitSystem, servingOverrides]
  )

  return { addRecipesToList, adding }
}
