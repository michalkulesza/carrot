import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import type {
  RecipeOut,
  SaveComponent,
  ShoppingListItemInput,
} from '@carrot/shared/types'
import { getShoppingListIngredient } from './helpers'

const ingredientKey = (componentIndex: number, ingredientIndex: number) =>
  `${componentIndex}-${ingredientIndex}`

export const useShoppingListActions = (
  recipe: RecipeOut | null,
  unitSystem: string,
  servingScale: number
) => {
  const { t } = useTranslation()
  const { addItems } = useShoppingList()
  const [sessionAdded, setSessionAdded] = useState<Set<string>>(new Set())

  const resetSessionAdded = useCallback(() => setSessionAdded(new Set()), [])

  // Keys are marked as added optimistically so rapid taps can't re-send them;
  // a failed request unmarks them again and tells the user.
  const addKeys = (keys: string[], items: ShoppingListItemInput[]) => {
    setSessionAdded((prev) => new Set([...prev, ...keys]))
    addItems.mutate(items, {
      onError: () => {
        setSessionAdded((prev) => {
          const next = new Set(prev)
          keys.forEach((key) => next.delete(key))

          return next
        })
        toast.danger(t('recipes.addToListFailed'), { timeout: 4000 })
      },
    })
  }

  const buildItem = (
    component: SaveComponent,
    ingredientIndex: number
  ): ShoppingListItemInput => ({
    id: createUuid(),
    text: getShoppingListIngredient(
      component,
      ingredientIndex,
      unitSystem,
      servingScale
    ),
    category: component.shopping_list_categories?.[ingredientIndex] ?? 'other',
  })

  const handleAddIngredient = (ci: number, ii: number) => {
    if (!recipe || sessionAdded.has(ingredientKey(ci, ii))) return
    const component = (recipe.components as SaveComponent[])[ci]
    if (!component) return
    addKeys([ingredientKey(ci, ii)], [buildItem(component, ii)])
  }

  const handleAddAllIngredients = (ci: number) => {
    if (!recipe) return
    const component = (recipe.components as SaveComponent[])[ci]
    if (!component) return
    const keys: string[] = []
    const items: ShoppingListItemInput[] = []
    component.ingredients.forEach((_, ii) => {
      const key = ingredientKey(ci, ii)
      if (sessionAdded.has(key)) return
      keys.push(key)
      items.push(buildItem(component, ii))
    })
    if (items.length === 0) return
    addKeys(keys, items)
  }

  const handleAddAllUnifiedIngredients = () => {
    recipe?.components.forEach((_, componentIndex) =>
      handleAddAllIngredients(componentIndex)
    )
  }

  return {
    sessionAdded,
    resetSessionAdded,
    handleAddIngredient,
    handleAddAllIngredients,
    handleAddAllUnifiedIngredients,
  }
}
