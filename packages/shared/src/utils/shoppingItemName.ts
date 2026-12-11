import { parseItemQuantity } from './itemQuantity'

// Must match the Python backend: strip quantity, NFKC, casefold, collapse whitespace.
export const shoppingItemNameKey = (text: string): string =>
  parseItemQuantity(text)
    .name.normalize('NFKC')
    .toLocaleLowerCase('und')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200)

export const shoppingItemDisplayName = (text: string): string => {
  const name = parseItemQuantity(text).name
  return name.charAt(0).toLocaleUpperCase() + name.slice(1)
}
