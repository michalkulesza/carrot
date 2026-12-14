import { useCallback, useRef } from 'react'
import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import * as Haptics from 'expo-haptics'
import { useTranslation } from 'react-i18next'
import { getWeekDates } from '@carrot/shared/hooks/useMealPlanDays'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import type { MealPlanEntry } from '@carrot/shared/types'
import { formatWeekdayShort, parseISODateLocal } from '@carrot/shared/utils/dateUtils'
import { menuIcons, type ContextMenuItem } from '../../components/ContextMenu'
import { formatWeekdayDayMonth, getWeekStartIso, shiftWeek } from '../../features/mealPlan/weeks'

const NAVIGATION_GUARD_MS = 600

export const useDishActions = ({ weekStartDay, locale }: { weekStartDay: number; locale: string }) => {
  const { t } = useTranslation()
  const router = useRouter()
  const { removeEntry, moveEntry } = useMealPlanMutations()
  const lastNavigationRef = useRef(0)

  const { mutate: removeMutate } = removeEntry
  const { mutate: moveMutate } = moveEntry

  const handleMove = useCallback(
    (entryId: string, toIso: string) => {
      moveMutate(
        { id: entryId, to: toIso },
        {
          onSuccess: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
          onError: () => Alert.alert(t('mealPlan.moveFailed')),
        },
      )
    },
    [moveMutate, t],
  )

  const handleRemove = useCallback(
    (entryId: string) => {
      removeMutate(entryId, { onError: () => Alert.alert(t('mealPlan.removeFailed')) })
    },
    [removeMutate, t],
  )

  const buildDayItems = useCallback(
    (entry: MealPlanEntry, weekStartIso: string): ContextMenuItem[] =>
      getWeekDates(weekStartIso).map((iso) => {
        const current = iso === entry.date

        return {
          key: iso,
          label: formatWeekdayDayMonth(iso, locale),
          checked: current,
          onPress: current ? undefined : () => handleMove(entry.id, iso),
        }
      }),
    [handleMove, locale],
  )

  const viewRecipe = useCallback(
    (entry: MealPlanEntry) => {
      const { recipe } = entry
      if (!recipe) return

      const now = Date.now()
      if (now - lastNavigationRef.current < NAVIGATION_GUARD_MS) return

      lastNavigationRef.current = now
      router.push({ pathname: '/recipe/[id]', params: { id: recipe.id, title: recipe.title } })
    },
    [router],
  )

  const buildMoveItem = useCallback(
    (entry: MealPlanEntry): ContextMenuItem => {
      const weekStartIso = getWeekStartIso(parseISODateLocal(entry.date), weekStartDay)
      const nextWeek = {
        key: 'next-week',
        label: t('mealPlan.nextWeekEllipsis'),
        submenu: { title: t('mealPlan.nextWeek'), items: buildDayItems(entry, shiftWeek(weekStartIso, 1)) },
      }

      return {
        key: 'move',
        label: t('mealPlan.moveTo'),
        icon: menuIcons.calendar,
        value: formatWeekdayShort(parseISODateLocal(entry.date), locale),
        submenu: { title: t('mealPlan.moveTo'), items: [...buildDayItems(entry, weekStartIso), nextWeek] },
      }
    },
    [buildDayItems, locale, t, weekStartDay],
  )

  const remove = useCallback((entry: MealPlanEntry) => handleRemove(entry.id), [handleRemove])

  return { viewRecipe, buildMoveItem, remove, handleMove }
}
