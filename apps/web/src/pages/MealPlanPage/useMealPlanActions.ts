import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { MealPlanEntry, MealPlanItemInput } from '@carrot/shared/types'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import { useAnnounce } from '../../hooks/useAnnounce'
import { refocusAfterChange } from '../../utils/refocusAfterChange'
import { entryTitle, entryToItem, itemKey } from './dishEntry'
import { formatDayLabel } from './helpers'

const UNDO_TOAST_MS = 6000
// Focus sitting on these is about to vanish (the dish's menu or the dish itself), not a choice.
const DISH_FOCUS = '[role="menu"], [data-dish-entry]'

const dishSelector = (id: string) => `[data-dish-entry="${CSS.escape(id)}"]`

/** Where focus goes when a dish is removed: its next (else previous) neighbour, else the day's add button. */
const findFallbackAfterRemoval = (entry: MealPlanEntry) => {
  const item = document.querySelector(dishSelector(entry.id))?.closest('li')
  const neighbour = (item?.nextElementSibling ?? item?.previousElementSibling)
    ?.querySelector<HTMLElement>('[data-dish-entry]')
    ?.getAttribute('data-dish-entry')
  const selector = neighbour
    ? dishSelector(neighbour)
    : `[data-day-add="${CSS.escape(entry.date)}"]`

  return () => document.querySelector<HTMLElement>(selector)
}

/**
 * Add / remove / move on the plan. Each call is ignored while the same one is still in flight,
 * so rapid repeated clicks cannot create duplicates.
 */
export const useMealPlanActions = () => {
  const { t, i18n } = useTranslation()
  const announce = useAnnounce()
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
    async (date: string, item: MealPlanItemInput) => {
      const added = await guard(
        `add|${date}|${itemKey(item)}`,
        () => addEntries.mutateAsync({ date, items: [item] }),
        () => toast.danger(t('mealPlan.addFailed'), { timeout: 3000 })
      )
      if (added) {
        const title = 'text' in item ? item.text : (item.recipe?.title ?? '')
        announce(
          t('a11y.planning.dishAdded', {
            title,
            day: formatDayLabel(date, i18n.language),
          })
        )
      }

      return added
    },
    [addEntries, announce, guard, i18n.language, t]
  )

  /** `title` only feeds the screen-reader announcement. */
  const moveDish = useCallback(
    async (id: string, to: string, title = '') => {
      const rebuilt = () =>
        document.querySelector<HTMLElement>(dishSelector(id))
      const before = rebuilt()
      const moved = await guard(
        `move|${id}`,
        () => moveEntry.mutateAsync({ id, to }),
        () => toast.danger(t('mealPlan.moveFailed'), { timeout: 3000 })
      )
      // The dish's button is rebuilt on its new day, which would drop focus to <body>.
      if (moved) {
        refocusAfterChange(
          () => (rebuilt() !== before ? rebuilt() : null),
          DISH_FOCUS
        )
        announce(
          t('a11y.planning.dishMoved', {
            title,
            day: formatDayLabel(to, i18n.language),
          })
        )
      }

      return moved
    },
    [announce, guard, i18n.language, moveEntry, t]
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
      const fallback = findFallbackAfterRemoval(entry)
      if (!(await removeDish(entry.id))) return

      refocusAfterChange(fallback, DISH_FOCUS)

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
