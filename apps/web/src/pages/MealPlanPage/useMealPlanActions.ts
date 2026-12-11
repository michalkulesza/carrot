import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { MealPlanEntry, MealPlanItemInput } from '@carrot/shared/types'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import { entryTitle, entryToItem, itemKey } from './dishEntry'

const UNDO_TOAST_MS = 6000

/**
 * Add / remove / move on the plan. Each call is ignored while the same one is still in flight,
 * so rapid repeated clicks cannot create duplicates.
 */
export const useMealPlanActions = () => {
  const { t } = useTranslation()
  const { addEntries, removeEntry, moveEntry } = useMealPlanMutations()
  const inFlight = useRef(new Set<string>())

  const guard = useCallback(
    async (key: string, run: () => Promise<unknown>, onError: () => void) => {
      if (inFlight.current.has(key)) return false

      inFlight.current.add(key)
      try {
        await run()

        return true
      } catch {
        onError()

        return false
      } finally {
        inFlight.current.delete(key)
      }
    },
    []
  )

  const addDish = useCallback(
    (date: string, item: MealPlanItemInput) =>
      guard(
        `add|${date}|${itemKey(item)}`,
        () => addEntries.mutateAsync({ date, items: [item] }),
        () => toast.danger(t('mealPlan.addFailed'), { timeout: 3000 })
      ),
    [addEntries, guard, t]
  )

  const moveDish = useCallback(
    (id: string, to: string) =>
      guard(
        `move|${id}`,
        () => moveEntry.mutateAsync({ id, to }),
        () => toast.danger(t('mealPlan.moveFailed'), { timeout: 3000 })
      ),
    [moveEntry, guard, t]
  )

  const removeDish = useCallback(
    (id: string) =>
      guard(
        `remove|${id}`,
        () => removeEntry.mutateAsync(id),
        () => toast.danger(t('mealPlan.removeFailed'), { timeout: 3000 })
      ),
    [removeEntry, guard, t]
  )

  /** Removes the dish and offers an Undo that puts the same recipe / text back on that date. */
  const removeWithUndo = useCallback(
    async (entry: MealPlanEntry) => {
      if (!(await removeDish(entry.id))) return

      let undone = false
      toast(t('mealPlan.removed', { name: entryTitle(entry) }), {
        timeout: UNDO_TOAST_MS,
        actionProps: {
          children: t('common.undo'),
          onPress: () => {
            if (undone) return

            undone = true
            void addDish(entry.date, entryToItem(entry))
          },
        },
      })
    },
    [addDish, removeDish, t]
  )

  return { addDish, moveDish, removeDish, removeWithUndo }
}
