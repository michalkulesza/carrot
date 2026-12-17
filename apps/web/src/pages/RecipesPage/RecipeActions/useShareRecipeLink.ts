import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import type { RecipeOut } from '@carrot/shared/types'
import { createPublicShare } from '../../../api/client'

/** Creates a public link and copies it to the clipboard. */
export const useShareRecipeLink = () => {
  const { t } = useTranslation()
  const running = useRef(false)

  return useCallback(
    async (recipe: RecipeOut) => {
      if (running.current) return
      running.current = true
      try {
        // Start the clipboard write inside the user gesture (iOS rejects writes after an await).
        const urlPromise = createPublicShare(recipe.id).then((s) => s.url)
        const canWriteItem =
          typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
        if (canWriteItem) {
          // Surface a create failure separately from a clipboard failure.
          urlPromise.catch(() => undefined)
        }
        const url = canWriteItem ? null : await urlPromise
        try {
          if (canWriteItem) {
            await navigator.clipboard.write([
              new ClipboardItem({
                'text/plain': urlPromise.then(
                  (u) => new Blob([u], { type: 'text/plain' })
                ),
              }),
            ])
          } else await navigator.clipboard.writeText(url!)
          toast.success(t('recipes.linkCopied'), { timeout: 3000 })
        } catch {
          // A failed create must report createError, not a copy error.
          const created = await urlPromise.then(
            () => true,
            () => false
          )
          if (!created) throw new Error('create failed')
          toast.danger(t('publicShare.copyError'), { timeout: 4000 })
        }
      } catch {
        toast.danger(t('publicShare.createError'), { timeout: 4000 })
      } finally {
        running.current = false
      }
    },
    [t]
  )
}
