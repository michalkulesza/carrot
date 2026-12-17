import { useCallback, useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import * as Sentry from '@sentry/react'
import type { RecipeOut } from '@carrot/shared/types'
import { useSemanticRecipeSearch } from '@carrot/shared/hooks/useRecipes'
import { useSearchTracking } from '@carrot/shared/hooks/useBrowseTracking'
import { foldForSearch } from '@carrot/shared/utils/searchFold'
import { buildSearchResults } from './helpers'

export const useRecipeSearch = (
  recipes: RecipeOut[],
  searchQuery: string,
  scopeKey: string
) => {
  const qc = useQueryClient()
  const query = foldForSearch(searchQuery.trim())
  const {
    semanticRecipes,
    isSemanticEnabled,
    isSemanticLoading,
    isSemanticError,
  } = useSemanticRecipeSearch(searchQuery, scopeKey)

  const { matches, aiMatches } = useMemo(
    () => buildSearchResults(recipes, query, semanticRecipes),
    [recipes, query, semanticRecipes]
  )

  useSearchTracking({
    query: searchQuery,
    isLoading: isSemanticLoading,
    literalCount: matches.length,
    semanticCount: aiMatches.length,
  })

  // The server already reports semantic_search failures; the client only leaves a trail.
  useEffect(() => {
    if (!isSemanticError) return
    Sentry.addBreadcrumb({
      category: 'search',
      message: 'carrot_ai_search_failed',
      level: 'warning',
    })
  }, [isSemanticError])

  const retryAi = useCallback(
    () => qc.invalidateQueries({ queryKey: ['recipes', 'semantic-search'] }),
    [qc]
  )

  return {
    matches,
    aiMatches,
    isAiEnabled: isSemanticEnabled,
    isAiLoading: isSemanticLoading,
    isAiError: isSemanticError,
    retryAi,
  }
}

export type RecipeSearchState = ReturnType<typeof useRecipeSearch>
