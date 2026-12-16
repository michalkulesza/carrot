import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  destinationShoppingCategory,
  type ShoppingCategory,
  type ShoppingListItem,
} from '@carrot/shared/types'
import type { ItemActions } from './itemActions'
import type { ShoppingBoard } from './useShoppingBoard'
import { useRemoveWithUndo } from './useRemoveWithUndo'
import { itemsInAisle, useReorderItem } from './useReorderItem'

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
    reorder,
    setEditing,
  } = board
  const { removeItems, clearCompletedItems } = useRemoveWithUndo(board)
  const reorderItem = useReorderItem(board)
  const clearedMessage = useCallback(
    (removed: ShoppingListItem[]) =>
      t('shoppingList.clearedAnnouncement', { count: removed.length }),
    [t]
  )

  const itemActions = useMemo<ItemActions>(() => {
    const inAisle = (items: ShoppingListItem[], category: ShoppingCategory) =>
      itemsInAisle(items, category, categoryOrder)

    return {
      categories: categoryOrder,
      onToggle: (item) =>
        toggle.mutate({ id: item.id, completed: item.completed }),
      onRename: (item, text) => editText.mutate({ id: item.id, text }),
      onEditStart: (item) => setEditing(item.id),
      onEditEnd: () => setEditing(null),
      onRemove: (item) =>
        void removeItems([item], () =>
          t('shoppingList.removedItem', { name: item.text })
        ),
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
      onReorder: reorderItem,
      onAddToAisle: (category, text) =>
        addItems.mutate([{ id: crypto.randomUUID(), text, category }]),
      onSetAisleDone: (category, done) => {
        const source = done ? incompleteItems : completedItems
        for (const item of inAisle(source, category))
          toggle.mutate({ id: item.id, completed: item.completed })
      },
      onClearAisleDone: (category) =>
        void removeItems(inAisle(completedItems, category), clearedMessage),
    }
  }, [
    t,
    categoryOrder,
    incompleteItems,
    completedItems,
    addItems,
    toggle,
    editText,
    reorder,
    setEditing,
    removeItems,
    reorderItem,
    clearedMessage,
  ])

  const clearDone = () => void clearCompletedItems(clearedMessage)

  const uncheckAll = () => {
    for (const item of completedItems)
      toggle.mutate({ id: item.id, completed: item.completed })
  }

  const clearAll = () => {
    void removeItems([...incompleteItems, ...completedItems], clearedMessage)
  }

  return { itemActions, clearDone, uncheckAll, clearAll }
}
