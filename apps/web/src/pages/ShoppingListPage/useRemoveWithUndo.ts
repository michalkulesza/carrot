import { useCallback } from 'react'
import type { ShoppingListItem } from '@carrot/shared/types'
import { refocusAfterChange } from '../../utils/refocusAfterChange'
import type { ShoppingBoard } from './useShoppingBoard'
import { useShoppingUndo } from './useShoppingUndo'

// Focus on a row (or its menu) is about to vanish with the row, so it is not a deliberate move.
const ROW_FOCUS = '[data-shopping-item], [role="menu"], [data-focus-layer]'

const rowSelector = (id: string) => `[data-shopping-item="${CSS.escape(id)}"]`

/** The first row still in the list after the removed ones (in page order), else the add field. */
const findFocusAfterRemoval = (removedIds: Set<string>) => {
  const rows = Array.from(
    document.querySelectorAll<HTMLElement>('[data-shopping-item]')
  )
  const firstRemoved = rows.findIndex((row) =>
    removedIds.has(row.dataset.shoppingItem ?? '')
  )
  const next =
    firstRemoved === -1
      ? undefined
      : rows
          .slice(firstRemoved)
          .find((row) => !removedIds.has(row.dataset.shoppingItem ?? ''))
  const nextId = next?.dataset.shoppingItem

  return () =>
    (nextId
      ? document.querySelector<HTMLElement>(rowSelector(nextId))
      : null) ?? document.querySelector<HTMLElement>('[data-shopping-add]')
}

/**
 * Deletes shopping items and offers Undo, but only for items the server really deleted. A delete
 * that fails (for example the item is being edited by someone else) rolls the row back, and
 * offering Undo for it would add a second copy.
 *
 * Deletes are hard deletes, so Undo re-adds the items as new rows at the end of their aisle (the
 * same path the desktop layout uses); other household members see them disappear and reappear.
 *
 * The removed row takes focus with it, so focus moves to the next row, else the add field.
 */
export const useRemoveWithUndo = (board: ShoppingBoard) => {
  const { removeMany, clearCompleted, completedItems } = board
  const { mutateAsync: removeManyItems } = removeMany
  const { mutateAsync: clearAllCompleted, isPending: isClearing } =
    clearCompleted
  const offerUndo = useShoppingUndo(board)

  const removeItems = useCallback(
    async (
      items: ShoppingListItem[],
      message: (removed: ShoppingListItem[]) => string
    ) => {
      const fallback = findFocusAfterRemoval(
        new Set(items.map((item) => item.id))
      )
      if (items.length === 0) return

      let deletedIds: string[]
      try {
        deletedIds = await removeManyItems(items.map((item) => item.id))
      } catch {
        return
      }
      const deleted = new Set(deletedIds)
      const removed = items.filter((item) => deleted.has(item.id))
      if (removed.length > 0) refocusAfterChange(fallback, ROW_FOCUS)
      offerUndo(message(removed), removed)
    },
    [removeManyItems, offerUndo]
  )

  const clearCompletedItems = useCallback(
    async (message: (removed: ShoppingListItem[]) => string) => {
      const cleared = completedItems
      if (cleared.length === 0 || isClearing) return

      const fallback = findFocusAfterRemoval(
        new Set(cleared.map((item) => item.id))
      )
      try {
        await clearAllCompleted()
      } catch {
        return
      }
      refocusAfterChange(fallback, ROW_FOCUS)
      offerUndo(message(cleared), cleared)
    },
    [clearAllCompleted, isClearing, completedItems, offerUndo]
  )

  return { removeItems, clearCompletedItems }
}
