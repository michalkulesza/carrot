import { useEffect, useMemo } from 'react'
import * as Sentry from '@sentry/react'
import type { RecipeOut } from '@carrot/shared/types'
import { useSemanticRecipeSearch } from '@carrot/shared/hooks/useRecipes'
import { useSearchTracking } from '@carrot/shared/hooks/useBrowseTracking'
import { buildSearchResults } from './helpers'

export const useRecipeSearch = (
  recipes: RecipeOut[],
  searchQuery: string,
  scopeKey: string
) => {
  const query = searchQuery.trim().toLowerCase()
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

  return {
    matches,
    aiMatches,
    isAiEnabled: isSemanticEnabled,
    isAiLoading: isSemanticLoading,
  }
}

export type RecipeSearchState = ReturnType<typeof useRecipeSearch>
