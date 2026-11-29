import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecipeOut } from '@carrot/shared/types'
import { useMealPlanMutations } from '@carrot/shared/hooks/useMealPlanMutations'
import { toISODate } from '@carrot/shared/utils/dateUtils'
import { errorHaptic, lightHaptic, successHaptic } from '../ui/haptics'
import { useMealPlanWeeks } from '../../features/mealPlan/useMealPlanWeeks'
import { getDayActionLabel, isRecipePlanned } from './helpers'

interface Confirmation {
  iso: string
  entryId: string | null
}

type FailedAction = 'add' | 'remove'

const NO_DATES: ReadonlySet<string> = new Set()

const withDate = (dates: ReadonlySet<string>, iso: string): ReadonlySet<string> => new Set(dates).add(iso)

const withoutDate = (dates: ReadonlySet<string>, iso: string): ReadonlySet<string> => {
  const next = new Set(dates)
  next.delete(iso)

  return next
}

interface UseAddToMealPlanParams {
  recipe: RecipeOut
  weekStartDay: number
  locale: string
  enabled: boolean
}

const getTodayIso = () => toISODate(new Date())

export const useAddToMealPlan = ({ recipe, weekStartDay, locale, enabled }: UseAddToMealPlanParams) => {
  const { t } = useTranslation()
  const { addEntries, removeEntry } = useMealPlanMutations()

  const [todayIso, setTodayIso] = useState(getTodayIso)
  const [selectedIso, setSelectedIso] = useState(todayIso)
  const [addedDates, setAddedDates] = useState(NO_DATES)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [failedAction, setFailedAction] = useState<FailedAction | null>(null)
  const addInFlightRef = useRef(false)

  const { weeks, entriesByDate, isLoading, loadNextWeek, resetWeeks } = useMealPlanWeeks({
    todayIso,
    weekStartDay,
    locale,
    enabled,
  })

  const isSelectedPlanned = isRecipePlanned(entriesByDate.get(selectedIso), recipe.id)

  const reset = useCallback(() => {
    const today = getTodayIso()

    setTodayIso(today)
    setSelectedIso(today)
    setAddedDates(NO_DATES)
    setConfirmation(null)
    setFailedAction(null)
    resetWeeks()
  }, [resetWeeks])

  const handleSelectDay = useCallback((iso: string) => {
    lightHaptic()
    setSelectedIso(iso)
    setConfirmation(null)
    setFailedAction(null)
  }, [])

  const handleAdd = useCallback(() => {
    if (addInFlightRef.current || isSelectedPlanned) return

    addInFlightRef.current = true
    const iso = selectedIso

    setFailedAction(null)
    setConfirmation(null)
    setAddedDates((dates) => withDate(dates, iso))

    addEntries.mutate(
      { date: iso, items: [{ recipeId: recipe.id, recipe }] },
      {
        onSuccess: (entries) => {
          const created = entries.find((entry) => entry.recipe?.id === recipe.id)

          successHaptic()
          setConfirmation({ iso, entryId: created?.id ?? null })
        },
        onError: () => {
          errorHaptic()
          setAddedDates((dates) => withoutDate(dates, iso))
          setFailedAction('add')
        },
        onSettled: () => {
          addInFlightRef.current = false
        },
      },
    )
  }, [addEntries, isSelectedPlanned, selectedIso, recipe])

  const entryIdToUndo = confirmation?.entryId ?? null
  const confirmationIso = confirmation?.iso ?? null

  const handleUndo = useCallback(() => {
    if (!entryIdToUndo || !confirmationIso || removeEntry.isPending) return

    setConfirmation(null)
    setAddedDates((dates) => withoutDate(dates, confirmationIso))

    removeEntry.mutate(entryIdToUndo, {
      onError: () => {
        errorHaptic()
        setFailedAction('remove')
      },
    })
  }, [entryIdToUndo, confirmationIso, removeEntry])

  const ctaLabel = useMemo(
    () => getDayActionLabel(isSelectedPlanned ? 'added' : 'add', selectedIso, todayIso, locale, t),
    [isSelectedPlanned, selectedIso, todayIso, locale, t],
  )

  const confirmationLabel = useMemo(
    () => (confirmationIso ? getDayActionLabel('added', confirmationIso, todayIso, locale, t) : null),
    [confirmationIso, todayIso, locale, t],
  )

  return {
    todayIso,
    selectedIso,
    weeks,
    isLoading,
    addedDates,
    isSelectedPlanned,
    ctaLabel,
    confirmationLabel,
    canUndo: entryIdToUndo !== null,
    failedAction,
    loadNextWeek,
    reset,
    handleSelectDay,
    handleAdd,
    handleUndo,
  }
}
