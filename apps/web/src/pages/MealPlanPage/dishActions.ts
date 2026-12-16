import type { MealPlanEntry } from '@carrot/shared/types'

/** What the dish context menu can do; supplied by the page. */
export interface DishActions {
  onView: (entry: MealPlanEntry) => void
  onCook: (entry: MealPlanEntry) => void
  onMoveToNextDay: (entry: MealPlanEntry) => void
  /** Moves the dish to `date` (the "Move to day…" submenu). */
  onMoveToDay: (entry: MealPlanEntry, date: string) => void
  /** First day of the week (0 = Sunday), so the submenu lists the dish's week and the next. */
  weekStartDay: number
  onSwap: (entry: MealPlanEntry) => void
  onRemove: (entry: MealPlanEntry) => void
}
