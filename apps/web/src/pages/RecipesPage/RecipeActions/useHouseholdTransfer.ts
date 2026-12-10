import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { reportBulkFailure } from '../../../lib/reportBulkFailure'

interface TransferState {
  recipes: RecipeOut[]
  target: HouseholdOut | null
  /** Chosen in the bulk bar, so `onBulkDone` runs after success. */
  bulk: boolean
}

const EMPTY_STATE: TransferState = { recipes: [], target: null, bulk: false }

export interface HouseholdTransfer {
  state: TransferState
  confirmOpen: boolean
  busy: boolean
  /** Asks to move these recipes to `target` (opens the confirmation). */
  requestMove: (
    recipes: RecipeOut[],
    target: HouseholdOut,
    bulk?: boolean
  ) => void
  confirmMove: () => void
  closeConfirm: () => void
}

/**
 * Move to household for one or more recipes: the target is chosen in a menu, then confirmed.
 * `onBulkDone` runs after a successful bulk request so the caller can clear the selection.
 */
export const useHouseholdTransfer = (
  activeHouseholdId: string | null,
  onBulkDone?: () => void
): HouseholdTransfer => {
  const { t } = useTranslation()
  const { moveToHousehold } = useRecipes(false)
  const [state, setState] = useState<TransferState>(EMPTY_STATE)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  const requestMove = useCallback(
    (recipes: RecipeOut[], target: HouseholdOut, bulk = false) => {
      setState({ recipes, target, bulk })
      setConfirmOpen(true)
    },
    []
  )

  const confirmMove = useCallback(async () => {
    const { recipes, target, bulk } = state
    if (!target || running.current) return
    running.current = true
    setBusy(true)
    try {
      await moveToHousehold.mutateAsync({
        recipeIds: recipes.map((r) => r.id),
        fromHouseholdId: activeHouseholdId ?? '',
        toHouseholdId: target.id,
      })
      toast.success(t('recipes.movedToHousehold', { household: target.name }), {
        timeout: 3000,
      })
      if (bulk) onBulkDone?.()
      setConfirmOpen(false)
    } catch {
      if (bulk) reportBulkFailure('move_household', recipes.length)
      toast.danger(t('recipes.moveToHouseholdFailed'), { timeout: 4000 })
    } finally {
      running.current = false
      setBusy(false)
    }
  }, [state, activeHouseholdId, moveToHousehold, onBulkDone, t])

  const closeConfirm = useCallback(() => {
    if (!running.current) setConfirmOpen(false)
  }, [])

  return { state, confirmOpen, busy, requestMove, confirmMove, closeConfirm }
}
