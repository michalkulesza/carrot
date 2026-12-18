import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import type {
  RecipeOut,
  SaveComponent,
  ShoppingListItemInput,
} from '@carrot/shared/types'
import { addToListErrorText } from '../../utils/addToListErrorText'
import { reuseItemIds } from '../../utils/reuseItemIds'
import { getShoppingListIngredient } from './helpers'
import {
  unclaimedKeys,
  withoutKeys,
  withStatus,
  type IngredientAddStatus,
  type IngredientAddStatuses,
} from './ingredientAddStatus'

const ingredientKey = (componentIndex: number, ingredientIndex: number) =>
  `${componentIndex}-${ingredientIndex}`

export const useShoppingListActions = (
  recipe: RecipeOut | null,
  unitSystem: string,
  servingScale: number
) => {
  const { t } = useTranslation()
  const { addItems } = useShoppingList()
  const [addStatuses, setAddStatuses] = useState<IngredientAddStatuses>(
    new Map()
  )
  // The ref is authoritative so two clicks in the same tick can't both claim a key.
  const statusesRef = useRef<IngredientAddStatuses>(new Map())
  const failedItemsRef = useRef<ShoppingListItemInput[]>([])
  const sessionRef = useRef(0)

  const applyStatuses = (
    update: (current: IngredientAddStatuses) => IngredientAddStatuses
  ) => {
    statusesRef.current = update(statusesRef.current)
    setAddStatuses(statusesRef.current)
  }

  const resetAddStatuses = useCallback(() => {
    sessionRef.current += 1
    statusesRef.current = new Map()
    failedItemsRef.current = []
    setAddStatuses(statusesRef.current)
  }, [])

  const sendItems = async (
    keys: string[],
    pendingItems: ShoppingListItemInput[]
  ) => {
    const session = sessionRef.current
    const items = reuseItemIds(pendingItems, failedItemsRef.current)
    const sentIds = new Set(items.map(({ id }) => id))
    failedItemsRef.current = failedItemsRef.current.filter(
      ({ id }) => !sentIds.has(id)
    )
    const settle = (status: IngredientAddStatus | null) => {
      if (session !== sessionRef.current) return
      applyStatuses((current) =>
        status ? withStatus(current, keys, status) : withoutKeys(current, keys)
      )
    }

    try {
      await addItems.mutateAsync(items)
      settle('added')
    } catch (error) {
      if (session === sessionRef.current) {
        failedItemsRef.current = [...failedItemsRef.current, ...items]
      }
      settle(null)
      toast.danger(addToListErrorText(error, t, t('recipes.addToListFailed')), {
        timeout: 4000,
      })
    }
  }

  const claimAndSend = (
    entries: { key: string; item: ShoppingListItemInput }[]
  ) => {
    const claimed = new Set(
      unclaimedKeys(
        statusesRef.current,
        entries.map(({ key }) => key)
      )
    )
    const toSend = entries.filter(({ key }) => claimed.has(key))
    if (toSend.length === 0) return
    const keys = toSend.map(({ key }) => key)
    applyStatuses((current) => withStatus(current, keys, 'pending'))
    void sendItems(
      keys,
      toSend.map(({ item }) => item)
    )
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
    if (!recipe) return
    const component = (recipe.components as SaveComponent[])[ci]
    if (!component) return
    claimAndSend([
      { key: ingredientKey(ci, ii), item: buildItem(component, ii) },
    ])
  }

  const handleAddAllIngredients = (ci: number) => {
    if (!recipe) return
    const component = (recipe.components as SaveComponent[])[ci]
    if (!component) return
    claimAndSend(
      component.ingredients.map((_, ii) => ({
        key: ingredientKey(ci, ii),
        item: buildItem(component, ii),
      }))
    )
  }

  const handleAddAllUnifiedIngredients = () => {
    recipe?.components.forEach((_, componentIndex) =>
      handleAddAllIngredients(componentIndex)
    )
  }

  return {
    addStatuses,
    resetAddStatuses,
    handleAddIngredient,
    handleAddAllIngredients,
    handleAddAllUnifiedIngredients,
  }
}
