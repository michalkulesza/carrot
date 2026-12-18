import type { ShoppingListItemInput } from '@carrot/shared/types'

const lineKey = (item: ShoppingListItemInput) => `${item.category}|${item.text}`

/**
 * Gives each line the id it had in the failed `previous` attempt. The server ignores ids it already
 * saved, so a retry never duplicates them, even when the selection changed in between.
 */
export const reuseItemIds = (
  items: ShoppingListItemInput[],
  previous: readonly ShoppingListItemInput[]
): ShoppingListItemInput[] => {
  const idsByLine = new Map<string, string[]>()
  for (const item of previous) {
    const key = lineKey(item)
    idsByLine.set(key, [...(idsByLine.get(key) ?? []), item.id])
  }

  return items.map((item) => {
    const id = idsByLine.get(lineKey(item))?.shift()

    return id ? { ...item, id } : item
  })
}
