import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '@carrot/shared/api/context'

const SHOPPING_LIST_KEY = ['shopping-list'] as const
const TOAST_MS = 6000

/** "Added to list" toast with a one-shot Undo that deletes the rows that were created. */
export const useUndoToast = () => {
  const { t } = useTranslation()
  const api = useApiClient()
  const qc = useQueryClient()

  return useCallback(
    (ids: string[]) => {
      const refresh = () =>
        qc.invalidateQueries({ queryKey: SHOPPING_LIST_KEY })
      let undone = false
      toast.success(t('preview.addedToList'), {
        timeout: TOAST_MS,
        actionProps: {
          children: t('common.undo'),
          onPress: () => {
            if (undone) return
            undone = true
            void Promise.all(
              ids.map((id) => api.deleteShoppingListItem(id))
            ).then(refresh, () => {
              void refresh()
              toast.danger(t('preview.undoFailed'), { timeout: 4000 })
            })
          },
        },
      })
    },
    [api, qc, t]
  )
}
