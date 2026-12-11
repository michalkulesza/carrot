import type {
  HouseholdOut,
  RecipeOut,
  RecipePlannedDays,
} from '@carrot/shared/types'

/** "<name> (copy)": the suffix is localized by the caller. */
export const buildCopyTitle = (title: string, suffix: string): string =>
  `${title} ${suffix}`

/** Households a recipe can be moved to: everything except the one being browsed. */
export const getOtherHouseholds = (
  households: readonly HouseholdOut[],
  activeHouseholdId: string | null
): HouseholdOut[] => households.filter((h) => h.id !== activeHouseholdId)

/** How many of the recipes are planned today or later (per `useRecipePlannedDays`). */
export const countRecipesWithPlannedDays = (
  recipeIds: readonly string[],
  plannedDays: RecipePlannedDays
): number => recipeIds.filter((id) => (plannedDays[id] ?? 0) > 0).length

/**
 * Households the selection can be moved to: every other household, and only when there is an
 * active household to move away from.
 */
export const getMoveTargets = (
  households: readonly HouseholdOut[],
  activeHouseholdId: string | null
): HouseholdOut[] =>
  activeHouseholdId === null || households.length < 2
    ? []
    : getOtherHouseholds(households, activeHouseholdId)

/**
 * Ingredient scale for a bulk add: the recipe's saved servings preference when there is one
 * (same rule as the Add to list popover), otherwise its own servings (scale 1).
 */
export const getBulkServingScale = (
  recipe: Pick<RecipeOut, 'id' | 'servings'>,
  servingOverrides: Readonly<Record<string, number>> | null | undefined
): number => {
  const servings = servingOverrides?.[recipe.id] ?? recipe.servings

  return recipe.servings && servings ? servings / recipe.servings : 1
}
