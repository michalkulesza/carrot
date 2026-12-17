import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback, useEffect, useMemo, useRef } from 'react'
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
    toggleMany,
    editText,
    reorder,
    setEditing,
  } = board
  const { mutate: addItem } = addItems
  const { mutate: toggleItem } = toggle
  const { mutate: setCompleted } = toggleMany
  const { mutate: renameItem } = editText
  const { mutate: reorderItems } = reorder
  const { removeItems, clearCompletedItems } = useRemoveWithUndo(board)
  const reorderItem = useReorderItem(board)
  const clearedMessage = useCallback(
    (removed: ShoppingListItem[]) =>
      t('shoppingList.clearedAnnouncement', { count: removed.length }),
    [t]
  )

  // Item lists are read at event time through a ref so `itemActions` stays stable while items
  // change, which lets the memoized rows skip re-rendering.
  const listsRef = useRef({ incompleteItems, completedItems })
  useEffect(() => {
    listsRef.current = { incompleteItems, completedItems }
  })

  const itemActions = useMemo<ItemActions>(() => {
    const inAisle = (items: ShoppingListItem[], category: ShoppingCategory) =>
      itemsInAisle(items, category, categoryOrder)

    return {
      categories: categoryOrder,
      onToggle: (item) =>
        toggleItem({ id: item.id, completed: item.completed }),
      onRename: (item, text) => renameItem({ id: item.id, text }),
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
        const siblings = inAisle(listsRef.current.incompleteItems, category)
          .filter((other) => other.id !== item.id)
          .map((other) => other.id)
        reorderItems({ [destination]: [...siblings, item.id] })
      },
      onReorder: reorderItem,
      onAddToAisle: (category, text) =>
        addItem([{ id: createUuid(), text, category }]),
      onSetAisleDone: (category, done) => {
        const { incompleteItems: open, completedItems: closed } =
          listsRef.current
        const source = done ? open : closed
        const ids = inAisle(source, category).map((item) => item.id)
        if (ids.length > 0) setCompleted({ ids, completed: done })
      },
      onClearAisleDone: (category) =>
        void removeItems(
          inAisle(listsRef.current.completedItems, category),
          clearedMessage
        ),
    }
  }, [
    t,
    categoryOrder,
    addItem,
    toggleItem,
    setCompleted,
    renameItem,
    reorderItems,
    setEditing,
    removeItems,
    reorderItem,
    clearedMessage,
  ])

  const clearDone = () => void clearCompletedItems(clearedMessage)

  const uncheckAll = () => {
    if (completedItems.length > 0)
      setCompleted({
        ids: completedItems.map((item) => item.id),
        completed: false,
      })
  }

  const clearAll = () => {
    void removeItems([...incompleteItems, ...completedItems], clearedMessage)
  }

  return { itemActions, clearDone, uncheckAll, clearAll }
}
