import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import { useBuyAgain } from '@carrot/shared/hooks/useBuyAgain'
import { usePreferences } from '@carrot/shared/hooks/usePreferences'
import {
  DEFAULT_SHOPPING_CATEGORIES,
  displayedShoppingCategory,
  type ShoppingCategory,
} from '@carrot/shared/types'
import type { Aisle } from './shoppingTypes'

/** The shopping list plus the derived aisle grouping (one entry per enabled category, empty ones included). */
export const useShoppingBoard = () => {
  const { preferences } = usePreferences()
  const { t } = useTranslation()
  // Every failed change has already been rolled back by the hook; tell the user it wasn't saved.
  const handleError = useCallback(() => {
    toast.danger(t('shoppingList.changeNotSaved'), { timeout: 3000 })
  }, [t])
  const list = useShoppingList({ onError: handleError })
  const { incompleteItems, completedItems, addItems } = list
  const buyAgain = useBuyAgain({
    items: incompleteItems,
    onAdd: (s) =>
      addItems.mutateAsync([
        { id: createUuid(), text: s.name, category: s.category },
      ]),
  })

  const categoryOrder = useMemo<ShoppingCategory[]>(() => {
    const enabled =
      preferences?.shopping_categories ?? DEFAULT_SHOPPING_CATEGORIES
    const ordered = enabled.filter(
      (category, index) => enabled.indexOf(category) === index
    )

    return ordered.includes('other') ? ordered : [...ordered, 'other']
  }, [preferences?.shopping_categories])

  const aisles = useMemo<Aisle[]>(() => {
    const items = [...incompleteItems, ...completedItems]

    return categoryOrder.map((category) => ({
      category,
      items: items.filter(
        (item) =>
          displayedShoppingCategory(item.category, categoryOrder) === category
      ),
    }))
  }, [categoryOrder, incompleteItems, completedItems])

  return {
    ...list,
    buyAgain,
    preferences,
    categoryOrder,
    aisles,
    total: incompleteItems.length + completedItems.length,
    done: completedItems.length,
  }
}

export type ShoppingBoard = ReturnType<typeof useShoppingBoard>
