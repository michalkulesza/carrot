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
        const share = await createPublicShare(recipe.id)
        try {
          await navigator.clipboard.writeText(share.url)
          toast.success(t('recipes.linkCopied'), { timeout: 3000 })
        } catch {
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
