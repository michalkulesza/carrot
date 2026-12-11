import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import type { HouseholdOut, RecipeOut } from '@carrot/shared/types'
import { runBulk } from './runBulk'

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
      const succeeded = await runBulk({
        run: async () => {
          await moveToHousehold.mutateAsync({
            recipeIds: recipes.map((r) => r.id),
            fromHouseholdId: activeHouseholdId ?? '',
            toHouseholdId: target.id,
          })
          toast.success(
            t('recipes.movedToHousehold', { household: target.name }),
            { timeout: 3000 }
          )
          if (bulk) onBulkDone?.()
        },
        failureMessage: t('recipes.moveToHouseholdFailed'),
        failureTimeoutMs: 4000,
        report: bulk
          ? { action: 'move_household', total: recipes.length }
          : undefined,
      })
      if (succeeded) setConfirmOpen(false)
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
