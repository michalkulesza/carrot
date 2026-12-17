import { getIngredientQuantityCount } from './ingredientUtils'

/** Units whose written form changes with the quantity ("1 clove", "3 cloves", "5 ząbków"). */
export const COUNTABLE_UNITS: ReadonlySet<string> = new Set([
  'cup',
  'clove',
  'leaf',
  'sheet',
  'slice',
  'can',
  'bunch',
  'pinch',
  'sprig',
  'handful',
  'piece',
  'cl',
])

type UnitTranslate = (key: string, options: { count: number; defaultValue: string }) => string

/**
 * Translates an ingredient unit, picking the plural form from the quantity.
 * Metric/imperial abbreviations (g, ml, kg, …) are invariant, so they always get count 1.
 */
export const translateUnit = (t: UnitTranslate, unit: string, qty: string): string => {
  const key = unit.toLowerCase()
  const count = COUNTABLE_UNITS.has(key) && qty ? getIngredientQuantityCount(qty) : 1

  return t(`units.${key}`, { count, defaultValue: unit })
}
