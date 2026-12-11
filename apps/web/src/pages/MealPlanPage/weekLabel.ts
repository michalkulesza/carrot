/** i18n key for the relative name of a week (offset from the current one), or null for plain ranges. */
export const weekLabelKey = (offset: number): string | null =>
  offset === 0
    ? 'mealPlan.thisWeek'
    : offset === 1
      ? 'mealPlan.nextWeek'
      : offset === -1
        ? 'mealPlan.lastWeek'
        : null
