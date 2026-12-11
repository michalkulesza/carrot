import type { MealPlanEntry } from '@carrot/shared/types'

/** What the dish context menu can do; supplied by the page. */
export interface DishActions {
  onView: (entry: MealPlanEntry) => void
  onCook: (entry: MealPlanEntry) => void
  onMoveToNextDay: (entry: MealPlanEntry) => void
  onSwap: (entry: MealPlanEntry) => void
  onRemove: (entry: MealPlanEntry) => void
}
