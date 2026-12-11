import type { TFunction } from 'i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import { taxonomyEntries, taxonomyLabel } from '@carrot/shared/taxonomy'
import { formatCookingTime } from '../../utils/formatCookingTime'

/** "20m · Pasta" for recipes, "Quick meal" for text entries. */
export const dishMeta = (entry: MealPlanEntry, t: TFunction): string => {
  const { recipe } = entry
  if (!recipe) return t('mealPlan.quickMeal')

  const first = recipe.taxonomy ? taxonomyEntries(recipe.taxonomy)[0] : null
  const parts = [
    recipe.total_time_minutes === null
      ? ''
      : formatCookingTime(recipe.total_time_minutes, t),
    first ? taxonomyLabel(t, first.group, first.slug) : '',
  ]

  return parts.filter(Boolean).join(' · ')
}
