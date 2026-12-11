import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import {
  acquireRecipeEditLock,
  MIN_EDIT_PENDING_MS,
} from '@carrot/shared/utils/recipeEditLock'
import { withMinimumDuration } from '@carrot/shared/utils/withMinimumDuration'
import { setRecipeEditLock } from '../../api/client'
import type { RecipeLockedConflict } from './useRecipeEditLock'

/** Acquires the edit lock (with a minimum pending duration) before switching the modal to editing. */
export const useEnterEditMode = (
  recipeId: string | undefined,
  onAcquired: () => void,
  onLocked: (conflict: RecipeLockedConflict) => void
) => {
  const { t } = useTranslation()
  const [editPending, setEditPending] = useState(false)
  const pendingRef = useRef(false)

  const enterEditMode = async () => {
    if (!recipeId || pendingRef.current) return
    pendingRef.current = true
    setEditPending(true)

    const lockApi = { setRecipeEditLock }
    const result = await withMinimumDuration(
      acquireRecipeEditLock(lockApi, recipeId),
      MIN_EDIT_PENDING_MS
    )

    pendingRef.current = false
    setEditPending(false)

    if (result.status === 'acquired') {
      onAcquired()

      return
    }
    if (result.status === 'locked') {
      onLocked(result.conflict)

      return
    }
    toast.danger(t('recipes.editLockCheckFailedTitle'), {
      description: t('recipes.editLockCheckFailedMessage'),
      timeout: 5000,
    })
  }

  return { editPending, enterEditMode }
}
