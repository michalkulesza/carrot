import type { MealPlanEntry, MealPlanItemInput } from '@carrot/shared/types'

export const entryTitle = (entry: MealPlanEntry): string =>
  entry.recipe?.title ?? entry.text ?? ''

export const entryToItem = (entry: MealPlanEntry): MealPlanItemInput =>
  entry.recipe
    ? { recipeId: entry.recipe.id, recipe: entry.recipe }
    : { text: entry.text ?? '' }

export const itemKey = (item: MealPlanItemInput): string =>
  'text' in item ? `text:${item.text.trim().toLowerCase()}` : item.recipeId
