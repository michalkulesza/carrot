import { useEffect, useRef } from 'react'
import { activeFilterCount, type BrowseFilterState } from '../taxonomy'
import { analytics, filterStateKey } from '../analytics'

const SEARCH_DEBOUNCE_MS = 800

export const useEmptyStateTracking = (isEmptyBecauseOfFilters: boolean, filters: BrowseFilterState) => {
  const lastKeyRef = useRef<string | null>(null)
  const key = filterStateKey(filters)
  const count = activeFilterCount(filters)

  useEffect(() => {
    if (!isEmptyBecauseOfFilters) {
      lastKeyRef.current = null
      return
    }
    if (lastKeyRef.current === key) return

    lastKeyRef.current = key
    analytics.track('browse_empty_state_shown', { active_filter_count: count })
  }, [isEmptyBecauseOfFilters, key, count])
}

interface SearchTrackingParams {
  query: string
  isLoading: boolean
  literalCount: number
  semanticCount: number
}

export const useSearchTracking = ({ query, isLoading, literalCount, semanticCount }: SearchTrackingParams) => {
  const countsRef = useRef({ literalCount, semanticCount })
  countsRef.current = { literalCount, semanticCount }
  const lastTrackedRef = useRef<string | null>(null)
  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed.length === 0) {
      lastTrackedRef.current = null
      return
    }
    if (isLoading || lastTrackedRef.current === trimmed) return

    const timer = setTimeout(() => {
      lastTrackedRef.current = trimmed
      analytics.track('browse_searched', {
        query_length: trimmed.length,
        literal_count: countsRef.current.literalCount,
        semantic_count: countsRef.current.semanticCount,
      })
    }, SEARCH_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [trimmed, isLoading])
}
