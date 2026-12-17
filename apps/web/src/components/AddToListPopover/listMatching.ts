import type { ShoppingListItem } from '@carrot/shared/types'
import {
  parseItemQuantity,
  parseItemText,
} from '../../pages/ShoppingListPage/itemQuantity'

/** Lower-cases and strips accents / extra spaces so "Double  Cream" matches "double cream". */
export const normalizeName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

/** Amount typed before a trailing ingredient name ("1 carton" in "1 carton double cream"), or null. */
const amountBeforeName = (text: string, name: string): string | null => {
  const trimmed = text.trim()
  const lower = trimmed.toLowerCase()
  const wanted = name.trim().toLowerCase()
  if (!wanted || !lower.endsWith(wanted)) return null
  const cut = trimmed.length - wanted.length
  if (cut > 0 && !/\s/.test(trimmed[cut - 1] ?? '')) return null

  return trimmed.slice(0, cut).trim()
}

/**
 * The quantity of the unticked shopping-list item for the same ingredient, or null when it is not
 * on the list. Items match by normalized name; a trailing name also counts, since list units are
 * free text ("1 carton double cream").
 */
export const findListedAmount = (
  name: string,
  items: ShoppingListItem[]
): string | null => {
  const wanted = normalizeName(name)
  if (!wanted) return null

  for (const item of items) {
    if (item.completed) continue
    if (normalizeName(parseItemQuantity(item.text).name) === wanted)
      return parseItemText(item.text).amount

    const amount = amountBeforeName(item.text, name)
    if (amount !== null) return amount
  }

  return null
}
