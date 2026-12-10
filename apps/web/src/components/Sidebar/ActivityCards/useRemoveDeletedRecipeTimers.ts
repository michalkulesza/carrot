import { useEffect, useRef } from 'react'
import * as Sentry from '@sentry/react'
import { useApiClient } from '@carrot/shared/api/context'
import { getErrorStatus } from '@carrot/shared/api/errors'
import type { RecipeOut } from '@carrot/shared/types'
import { useTimers } from '../../../context/TimerContext'

/**
 * Cancels timers whose recipe no longer exists. The recipe list updates from the
 * recipe stream; a timer whose recipe is missing from the list is confirmed
 * with a lookup so recipes of another household are not mistaken for deleted ones.
 */
export const useRemoveDeletedRecipeTimers = (
  recipes: RecipeOut[],
  recipesLoading: boolean
) => {
  const api = useApiClient()
  const { timers, cancelTimer } = useTimers()
  const checking = useRef(new Set<string>())
  const confirmedExisting = useRef(new Set<string>())

  useEffect(() => {
    if (recipesLoading) return
    const listed = new Set(recipes.map((recipe) => recipe.id))
    listed.forEach((id) => confirmedExisting.current.delete(id))

    const recipeIds = new Set([...timers.values()].map((t) => t.recipeId))
    recipeIds.forEach((recipeId) => {
      if (
        listed.has(recipeId) ||
        confirmedExisting.current.has(recipeId) ||
        checking.current.has(recipeId)
      )
        return
      checking.current.add(recipeId)
      api
        .fetchRecipe(recipeId)
        .then(() => confirmedExisting.current.add(recipeId))
        .catch((error: unknown) => {
          if (getErrorStatus(error) !== 404) return
          Sentry.addBreadcrumb({
            category: 'timer',
            message: 'timer_removed_recipe_deleted',
            level: 'info',
          })
          for (const timer of timers.values()) {
            if (timer.recipeId === recipeId) cancelTimer(timer.id)
          }
        })
        .finally(() => checking.current.delete(recipeId))
    })
  }, [api, cancelTimer, recipes, recipesLoading, timers])
}
