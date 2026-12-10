import type {
  RecipeOut,
  SaveComponent,
  ShoppingCategory,
  ShoppingListItem,
  ShoppingListItemInput,
} from '@carrot/shared/types'
import { createRandomId } from '@carrot/shared/utils/randomId'
import { parseItemText } from '../../pages/ShoppingListPage/itemQuantity'
import { getShoppingListIngredient } from '../RecipeDetailModal/helpers'
import { findListedAmount } from './listMatching'

export interface IngredientRow {
  /** `${componentIndex}-${ingredientIndex}` */
  key: string
  amount: string
  name: string
  /** Full scaled line that is stored on the list. */
  text: string
  category: ShoppingCategory
  /** Amount already on the list ('' when that item has no quantity), null when not on the list. */
  inList: string | null
}

export const getServingScale = (
  recipeServings: number | null,
  servings: number | null
): number => (recipeServings && servings ? servings / recipeServings : 1)

export const buildRows = (
  recipe: RecipeOut,
  unitSystem: string,
  scale: number,
  listItems: ShoppingListItem[]
): IngredientRow[] =>
  (recipe.components as SaveComponent[]).flatMap((component, ci) =>
    component.ingredients.map((_, ii) => {
      const text = getShoppingListIngredient(component, ii, unitSystem, scale)
      const parsed = parseItemText(text)

      return {
        key: `${ci}-${ii}`,
        amount: parsed.amount,
        name: parsed.name,
        text,
        category: component.shopping_list_categories?.[ii] ?? 'other',
        inList: findListedAmount(parsed.name, listItems),
      }
    })
  )

/** Ingredients already on the list start unticked; the user's own toggles win. */
export const isRowChecked = (
  row: IngredientRow,
  overrides: ReadonlyMap<string, boolean>
): boolean => overrides.get(row.key) ?? row.inList === null

export const toInputs = (
  rows: IngredientRow[],
  overrides: ReadonlyMap<string, boolean>
): ShoppingListItemInput[] =>
  rows
    .filter((row) => isRowChecked(row, overrides) && row.text.trim() !== '')
    .map((row) => ({
      id: createRandomId(),
      text: row.text,
      category: row.category,
    }))

/** Same ticked lines with the same text reuse the ids of the previous attempt, so a retry never duplicates. */
export const itemsSignature = (items: ShoppingListItemInput[]): string =>
  items.map((item) => `${item.category}|${item.text}`).join('\n')
