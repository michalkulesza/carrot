import { createUuid } from '@carrot/shared/utils/randomId'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { ShoppingListItem } from '@carrot/shared/types'
import type { ShoppingBoard } from './useShoppingBoard'

const UNDO_TOAST_MS = 6000

/**
 * "Cleared 6 items / Removed X" toast with a one-shot Undo that re-adds the deleted items (ticked
 * ones are ticked again), so removals on the list are never one click from permanent.
 */
export const useShoppingUndo = ({ addItems, toggleMany }: ShoppingBoard) => {
  const { t } = useTranslation()
  // Depend on the stable mutate functions, not the whole (per-render) mutation results.
  const { mutateAsync: addItemsAsync } = addItems
  const { mutate: setCompleted } = toggleMany

  const restore = useCallback(
    async (items: ShoppingListItem[]) => {
      const restored = items.map((item) => ({
        id: createUuid(),
        text: item.text,
        category: item.category,
        completed: item.completed,
      }))

      try {
        await addItemsAsync(
          restored.map(({ id, text, category }) => ({ id, text, category }))
        )
        const tickedIds = restored
          .filter((item) => item.completed)
          .map((item) => item.id)
        if (tickedIds.length > 0)
          setCompleted({ ids: tickedIds, completed: true })
      } catch {
        toast.danger(t('preview.undoFailed'), { timeout: 4000 })
      }
    },
    [addItemsAsync, setCompleted, t]
  )

  return useCallback(
    (message: string, items: ShoppingListItem[]) => {
      if (items.length === 0) return

      let undone = false
      toast(message, {
        timeout: UNDO_TOAST_MS,
        actionProps: {
          children: t('common.undo'),
          onPress: () => {
            if (undone) return

            undone = true
            void restore(items)
          },
        },
      })
    },
    [restore, t]
  )
}
