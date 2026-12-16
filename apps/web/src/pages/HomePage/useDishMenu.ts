import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { MealPlanEntry } from '@carrot/shared/types'
import type { ContextMenuEntry } from '../../components/ContextMenu/types'
import { buildDishMenu } from '../MealPlanPage/buildDishMenu'
import { useMealPlanActions } from '../MealPlanPage/useMealPlanActions'
import { entryTitle } from '../MealPlanPage/dishEntry'
import { addDays, startOfWeek } from '../MealPlanPage/weekUtils'
import { planPath } from './helpers'
import { useRepeatGuard } from './useRepeatGuard'

/** View / Start are buttons on Home's cards, so the shared dish menu leaves them out. */
const BUTTON_ROWS = new Set(['view', 'cook', 'sep-recipe'])
const NOOP = () => undefined

interface UseDishMenuArgs {
  entry: MealPlanEntry
  todayIso: string
  weekStartDay: number
  onAddToList: () => void
}

/**
 * The ··· menu entries for one planned dish: move to next day, swap (opens the plan page), add to
 * the shopping list and remove with Undo. Repeated picks are ignored while the action is in flight.
 */
export const useDishMenu = ({
  entry,
  todayIso,
  weekStartDay,
  onAddToList,
}: UseDishMenuArgs): ContextMenuEntry[] => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { moveDish, removeWithUndo } = useMealPlanActions()
  const swapRepeated = useRepeatGuard()

  return useMemo(
    () =>
      buildDishMenu(
        entry,
        t,
        {
          onView: NOOP,
          onCook: NOOP,
          onMoveToNextDay: (item) =>
            void moveDish(item.id, addDays(item.date, 1), entryTitle(item)),
          onMoveToDay: (item, date) =>
            void moveDish(item.id, date, entryTitle(item)),
          weekStartDay,
          onSwap: (item) => {
            if (swapRepeated()) return

            navigate(
              planPath(
                startOfWeek(item.date, weekStartDay),
                startOfWeek(todayIso, weekStartDay),
                item.id
              )
            )
          },
          onRemove: (item) => void removeWithUndo(item),
        },
        onAddToList
      ).filter((item) => !BUTTON_ROWS.has(item.id)),
    [
      entry,
      t,
      moveDish,
      removeWithUndo,
      navigate,
      swapRepeated,
      weekStartDay,
      todayIso,
      onAddToList,
    ]
  )
}
