import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useCookCounts } from '@carrot/shared/hooks/useCookCounts'
import type { RecipeOut } from '@carrot/shared/types'
import { useHousehold } from '../../../context/HouseholdContext'
import { useRouteNavigation } from '../../../routing/RouteNavigationContext'
import { useMealPlanActions } from '../../MealPlanPage/useMealPlanActions'
import { firstFreeDay, formatWeekdayLong, rankIdeas } from '../helpers'
import type { HomeWeek } from '../useHomeWeek'
import { useRepeatGuard } from '../useRepeatGuard'

/** Recipe ideas for the first free day left this week, and the actions on them. */
export const useIdeas = (
  week: HomeWeek,
  recipes: readonly RecipeOut[],
  locale: string
) => {
  const { t } = useTranslation()
  const { activeHouseholdId } = useHousehold()
  const { openRecipe } = useRouteNavigation()
  const { addDish } = useMealPlanActions()
  const { counts } = useCookCounts(activeHouseholdId)
  const [planningId, setPlanningId] = useState<string | null>(null)
  const openRepeated = useRepeatGuard()
  const { dates, entriesByDate, todayIso } = week

  const freeDay = useMemo(
    () => firstFreeDay(dates, entriesByDate, todayIso),
    [dates, entriesByDate, todayIso]
  )
  const ideas = useMemo(() => {
    const plannedIds = new Set(
      [...entriesByDate.values()].flatMap((entries) =>
        entries.flatMap((entry) => (entry.recipe ? [entry.recipe.id] : []))
      )
    )

    return rankIdeas(recipes, { plannedIds, counts, seed: todayIso })
  }, [entriesByDate, recipes, counts, todayIso])

  const open = useCallback(
    (recipe: RecipeOut) => {
      if (openRepeated()) return

      openRecipe(recipe.id)
    },
    [openRecipe, openRepeated]
  )

  /** One add at a time: the buttons stay disabled until it lands (the plan then shows the dish). */
  const plan = useCallback(
    async (recipe: RecipeOut) => {
      if (!freeDay || planningId !== null) return

      setPlanningId(recipe.id)
      try {
        const added = await addDish(freeDay, {
          recipeId: recipe.id,
          recipe,
        })
        if (added)
          toast.success(
            t('mealPlan.addedToDay', {
              day: formatWeekdayLong(freeDay, locale),
            }),
            { timeout: 3000 }
          )
      } finally {
        setPlanningId(null)
      }
    },
    [addDish, freeDay, locale, planningId, t]
  )

  return { freeDay, ideas, counts, planningId, open, plan }
}
