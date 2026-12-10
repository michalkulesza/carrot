import type {
  RecipeOut,
  SaveComponent,
  ShoppingListItemInput,
} from '@carrot/shared/types'
import { getShoppingListIngredient } from '../../../components/RecipeDetailModal/helpers'

/** Every ingredient of every recipe at default servings, as shopping list rows. */
export const buildShoppingItems = (
  recipes: readonly RecipeOut[],
  unitSystem: string,
  createId: () => string
): ShoppingListItemInput[] =>
  recipes.flatMap((recipe) =>
    (recipe.components as SaveComponent[]).flatMap((component) =>
      component.ingredients.map((_, index) => ({
        id: createId(),
        text: getShoppingListIngredient(component, index, unitSystem, 1),
        category: component.shopping_list_categories?.[index] ?? 'other',
      }))
    )
  )
