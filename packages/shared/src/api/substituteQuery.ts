import type { SubstituteRequest } from '../types'
import type { ApiClient } from './client'

const SUBSTITUTE_GC_MS = 30 * 60 * 1000

const normaliseLine = (lineText: string) => lineText.trim().toLowerCase().replace(/\s+/g, ' ')

const sortedAvoid = (avoid: string[]) => avoid.map((allergen) => allergen.toLowerCase()).sort()

export const substituteQueryKey = (recipeId: string, lineText: string, avoid: string[]) =>
  ['allergen-substitute', recipeId, normaliseLine(lineText), sortedAvoid(avoid)] as const

export const substituteQueryOptions = (
  api: Pick<ApiClient, 'suggestSubstitute'>,
  recipeId: string,
  request: SubstituteRequest,
  lineText: string,
) =>
  ({
    queryKey: substituteQueryKey(recipeId, lineText, request.avoid),
    queryFn: () => api.suggestSubstitute(recipeId, request),
    staleTime: Infinity,
    gcTime: SUBSTITUTE_GC_MS,
    retry: false,
  })
