import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@heroui/react'
import { useRecipes } from '@carrot/shared/hooks/useRecipes'
import type { RecipeOut } from '@carrot/shared/types'
import { deleteRecipe } from '../../../api/client'
import { reportBulkFailure } from '../../../lib/reportBulkFailure'

/** What is waiting for delete confirmation: one recipe, or several chosen in the bulk bar. */
export type DeleteRequest =
  | { kind: 'single'; recipe: RecipeOut }
  | { kind: 'bulk'; recipes: RecipeOut[] }

export interface DeleteRecipes {
  request: DeleteRequest | null
  deleting: boolean
  requestSingle: (recipe: RecipeOut) => void
  requestBulk: (recipes: RecipeOut[]) => void
  cancel: () => void
  confirm: () => void
}

/** Delete with a confirmation step; `onDone` runs after a successful delete (bulk callers clear the selection). */
export const useDeleteRecipes = (
  onRecipeDeleted: (id: string) => void,
  onDone?: () => void
): DeleteRecipes => {
  const { t } = useTranslation()
  const { removeMany } = useRecipes(false)
  const [request, setRequest] = useState<DeleteRequest | null>(null)
  const [deleting, setDeleting] = useState(false)
  const running = useRef(false)

  const requestSingle = useCallback(
    (recipe: RecipeOut) => setRequest({ kind: 'single', recipe }),
    []
  )
  const requestBulk = useCallback(
    (recipes: RecipeOut[]) => setRequest({ kind: 'bulk', recipes }),
    []
  )
  const cancel = useCallback(() => {
    if (!running.current) setRequest(null)
  }, [])

  const confirm = useCallback(async () => {
    if (!request || running.current) return
    running.current = true
    setDeleting(true)
    try {
      if (request.kind === 'single') {
        await deleteRecipe(request.recipe.id)
        onRecipeDeleted(request.recipe.id)
        toast.danger(t('recipes.recipeDeleted'), { timeout: 3000 })
      } else {
        await removeMany.mutateAsync(request.recipes.map((r) => r.id))
        toast.danger(
          t('recipes.recipesDeleted', { count: request.recipes.length }),
          { timeout: 3000 }
        )
        onDone?.()
      }
      setRequest(null)
    } catch {
      if (request.kind === 'bulk')
        reportBulkFailure('delete', request.recipes.length)
      toast.danger(
        t(
          request.kind === 'single'
            ? 'recipes.failedToDelete'
            : 'recipes.failedToDeleteMany'
        ),
        { timeout: 3000 }
      )
    } finally {
      running.current = false
      setDeleting(false)
    }
  }, [onDone, onRecipeDeleted, removeMany, request, t])

  return { request, deleting, requestSingle, requestBulk, cancel, confirm }
}
