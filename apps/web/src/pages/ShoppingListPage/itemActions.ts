import type { ShoppingCategory, ShoppingListItem } from '@carrot/shared/types'

/** What an item row or aisle header can do; the desktop layout wires these to the shopping list. */
export interface ItemActions {
  categories: ShoppingCategory[]
  onToggle: (item: ShoppingListItem) => void
  onRename: (item: ShoppingListItem, text: string) => void
  onEditStart: (item: ShoppingListItem) => void
  onEditEnd: () => void
  onRemove: (item: ShoppingListItem) => void
  onMove: (item: ShoppingListItem, category: ShoppingCategory) => void
  /** Moves an open item one place up or down within `aisle` (the keyboard alternative to dragging). */
  onReorder: (
    item: ShoppingListItem,
    aisle: ShoppingCategory,
    direction: 'up' | 'down'
  ) => void
  onAddToAisle: (category: ShoppingCategory, text: string) => void
  onSetAisleDone: (category: ShoppingCategory, done: boolean) => void
  onClearAisleDone: (category: ShoppingCategory) => void
}
