import type {
  RecipeOut,
  SaveComponent,
  ShoppingListItemInput,
} from '@carrot/shared/types'
import { getShoppingListIngredient } from '../../../components/RecipeDetailModal/helpers'
import { getBulkServingScale } from './helpers'

/** Every ingredient of every recipe at its default servings (saved preference or its own), as shopping list rows. */
export const buildShoppingItems = (
  recipes: readonly RecipeOut[],
  unitSystem: string,
  createId: () => string,
  servingOverrides?: Readonly<Record<string, number>> | null
): ShoppingListItemInput[] =>
  recipes.flatMap((recipe) => {
    const scale = getBulkServingScale(recipe, servingOverrides)

    return (recipe.components as SaveComponent[]).flatMap((component) =>
      component.ingredients.map((_, index) => ({
        id: createId(),
        text: getShoppingListIngredient(component, index, unitSystem, scale),
        category: component.shopping_list_categories?.[index] ?? 'other',
      }))
    )
  })
