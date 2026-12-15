import type { TFunction } from 'i18next'
import type { HouseholdOut } from '@carrot/shared/types'

/** "Current · 3 people · 125 recipes" / "2 people · 38 recipes" (the sub-line of a household row). */
export const getHouseholdSubline = (
  household: HouseholdOut,
  isCurrent: boolean,
  t: TFunction
): string =>
  [
    isCurrent ? t('settings.active') : null,
    t('settings.peopleCount', { count: Math.max(household.member_count, 1) }),
    t('households.recipeCount', { count: household.recipe_count }),
  ]
    .filter(Boolean)
    .join(' · ')
