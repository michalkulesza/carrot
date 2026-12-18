import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useShoppingList } from '@carrot/shared/hooks/useShoppingList'
import type { ShoppingListItemInput } from '@carrot/shared/types'
import { addToListErrorText } from '../../utils/addToListErrorText'
import { reuseItemIds } from '../../utils/reuseItemIds'
import { useUndoToast } from './useUndoToast'

/** Adds the ticked lines once at a time; a retry after a failure re-sends the same client ids. */
export const useAddSelected = (onDone: () => void) => {
  const { t } = useTranslation()
  const { addItems } = useShoppingList()
  const showUndo = useUndoToast()
  const [pending, setPending] = useState(false)
  const runningRef = useRef(false)
  const failedItemsRef = useRef<ShoppingListItemInput[]>([])

  const add = useCallback(
    async (items: ShoppingListItemInput[]) => {
      if (runningRef.current || items.length === 0) return
      runningRef.current = true
      setPending(true)
      const toSend = reuseItemIds(items, failedItemsRef.current)
      failedItemsRef.current = toSend
      try {
        const added = await addItems.mutateAsync(toSend)
        failedItemsRef.current = []
        showUndo((added.length > 0 ? added : toSend).map((item) => item.id))
        onDone()
      } catch (error) {
        toast.danger(
          addToListErrorText(error, t, t('preview.addToListFailed')),
          { timeout: 4000 }
        )
      } finally {
        runningRef.current = false
        setPending(false)
      }
    },
    [addItems, onDone, showUndo, t]
  )

  return { add, pending }
}
