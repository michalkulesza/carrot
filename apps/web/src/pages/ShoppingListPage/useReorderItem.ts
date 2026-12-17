import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import {
  destinationShoppingCategory,
  type ShoppingCategory,
  type ShoppingListItem,
} from '@carrot/shared/types'
import { useAnnounce } from '../../hooks/useAnnounce'
import type { ShoppingBoard } from './useShoppingBoard'

/** The items of `items` that are shown in `category` (hidden aisles fold into "other"). */
export const itemsInAisle = (
  items: ShoppingListItem[],
  category: ShoppingCategory,
  categoryOrder: ShoppingCategory[]
) =>
  items.filter(
    (item) =>
      destinationShoppingCategory(item.category, category, categoryOrder) ===
      item.category
  )

/**
 * Moves an open item one place up or down within its aisle: the tap and keyboard alternative to
 * dragging, shared by the desktop and phone layouts so both save and announce the same way.
 */
export const useReorderItem = ({
  incompleteItems,
  categoryOrder,
  reorder,
}: ShoppingBoard) => {
  const { mutate: reorderItems } = reorder
  const { t } = useTranslation()
  const announce = useAnnounce()

  return useCallback(
    (
      item: ShoppingListItem,
      aisle: ShoppingCategory,
      direction: 'up' | 'down'
    ) => {
      const destination = destinationShoppingCategory(
        item.category,
        aisle,
        categoryOrder
      )
      const ids = itemsInAisle(incompleteItems, aisle, categoryOrder).map(
        (other) => other.id
      )
      const from = ids.indexOf(item.id)
      const to = direction === 'up' ? from - 1 : from + 1
      if (from === -1 || to < 0 || to >= ids.length) return
      const fromId = ids[from]
      const toId = ids[to]
      if (fromId === undefined || toId === undefined) return
      ids[from] = toId
      ids[to] = fromId
      reorderItems({ [destination]: ids })
      announce(
        t('a11y.planning.itemMoved', {
          name: item.text,
          position: to + 1,
          total: ids.length,
        })
      )
    },
    [incompleteItems, categoryOrder, reorderItems, announce, t]
  )
}
