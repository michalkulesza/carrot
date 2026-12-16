import { useMemo } from 'react'
import type { MealPlanEntry } from '@carrot/shared/types'
import type { SidePanelMode } from './SidePanel'
import type { DishActions } from './dishActions'
import { entryTitle } from './dishEntry'
import { addDays } from './weekUtils'

interface UseDishActionsArgs {
  openRecipe: (id: string, options?: { cook?: boolean }) => void
  moveDish: (id: string, to: string, title?: string) => Promise<boolean>
  removeWithUndo: (entry: MealPlanEntry) => Promise<void>
  openPicker: (mode: SidePanelMode) => void
  weekStartDay: number
}

/** Binds the dish context menu rows to navigation, the plan mutations and the picker. */
export const useDishActions = ({
  openRecipe,
  moveDish,
  removeWithUndo,
  openPicker,
  weekStartDay,
}: UseDishActionsArgs): DishActions =>
  useMemo(
    () => ({
      onView: (entry) => {
        if (entry.recipe) openRecipe(entry.recipe.id)
      },
      onCook: (entry) => {
        if (entry.recipe) openRecipe(entry.recipe.id, { cook: true })
      },
      onMoveToNextDay: (entry) =>
        void moveDish(entry.id, addDays(entry.date, 1), entryTitle(entry)),
      onMoveToDay: (entry, date) =>
        void moveDish(entry.id, date, entryTitle(entry)),
      weekStartDay,
      onSwap: (entry) =>
        openPicker({
          kind: 'picker',
          date: entry.date,
          replaceEntryId: entry.id,
        }),
      onRemove: (entry) => void removeWithUndo(entry),
    }),
    [openRecipe, moveDish, removeWithUndo, openPicker, weekStartDay]
  )
