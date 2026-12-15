import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  destinationShoppingCategory,
  type ShoppingCategory,
  type ShoppingListItem,
} from '@carrot/shared/types'
import type { ItemActions } from './itemActions'
import type { ShoppingBoard } from './useShoppingBoard'
import { useShoppingUndo } from './useShoppingUndo'

/** Wires every item / aisle / header action of the desktop layout to the shopping list mutations. */
export const useDesktopActions = (board: ShoppingBoard) => {
  const { t } = useTranslation()
  const {
    incompleteItems,
    completedItems,
    categoryOrder,
    addItems,
    toggle,
    editText,
    remove,
    reorder,
    clearCompleted,
    setEditing,
  } = board
  const offerUndo = useShoppingUndo(board)

  const itemActions = useMemo<ItemActions>(() => {
    const inAisle = (items: ShoppingListItem[], category: ShoppingCategory) =>
      items.filter(
        (item) =>
          destinationShoppingCategory(
            item.category,
            category,
            categoryOrder
          ) === item.category
      )
    const removeItems = (items: ShoppingListItem[]) => {
      for (const item of items) remove.mutate(item.id)
      offerUndo(
        t('shoppingList.clearedAnnouncement', { count: items.length }),
        items
      )
    }

    return {
      categories: categoryOrder,
      onToggle: (item) =>
        toggle.mutate({ id: item.id, completed: item.completed }),
      onRename: (item, text) => editText.mutate({ id: item.id, text }),
      onEditStart: (item) => setEditing(item.id),
      onEditEnd: () => setEditing(null),
      onRemove: (item) => {
        remove.mutate(item.id)
        offerUndo(t('shoppingList.removedItem', { name: item.text }), [item])
      },
      onMove: (item, category) => {
        const destination = destinationShoppingCategory(
          item.category,
          category,
          categoryOrder
        )
        const siblings = inAisle(incompleteItems, category)
          .filter((other) => other.id !== item.id)
          .map((other) => other.id)
        reorder.mutate({ [destination]: [...siblings, item.id] })
      },
      onAddToAisle: (category, text) =>
        addItems.mutate([{ id: crypto.randomUUID(), text, category }]),
      onSetAisleDone: (category, done) => {
        const source = done ? incompleteItems : completedItems
        for (const item of inAisle(source, category))
          toggle.mutate({ id: item.id, completed: item.completed })
      },
      onClearAisleDone: (category) =>
        removeItems(inAisle(completedItems, category)),
    }
  }, [
    t,
    categoryOrder,
    incompleteItems,
    completedItems,
    addItems,
    toggle,
    editText,
    remove,
    reorder,
    setEditing,
    offerUndo,
  ])

  const clearDone = () => {
    const cleared = completedItems
    if (cleared.length === 0) return

    clearCompleted.mutate()
    offerUndo(
      t('shoppingList.clearedAnnouncement', { count: cleared.length }),
      cleared
    )
  }

  const uncheckAll = () => {
    for (const item of completedItems)
      toggle.mutate({ id: item.id, completed: item.completed })
  }

  const clearAll = () => {
    const all = [...incompleteItems, ...completedItems]
    for (const item of all) remove.mutate(item.id)
    offerUndo(t('shoppingList.clearedAnnouncement', { count: all.length }), all)
  }

  return { itemActions, clearDone, uncheckAll, clearAll }
}
