import type { ShoppingCategory, ShoppingListItem } from '@carrot/shared/types'

export interface Aisle {
  category: ShoppingCategory
  items: ShoppingListItem[]
}
