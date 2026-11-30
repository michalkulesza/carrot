import { useMemo, type RefObject } from 'react'
import { countChangedRecipes, type BrowseListItem } from './helpers'

const LARGE_CHANGE_THRESHOLD = 8

interface UseListChangeAnimationsParams {
  items: BrowseListItem[]
  previousIdsRef: RefObject<Set<string> | null>
  sheetOpen: boolean
}

export const useListChangeAnimations = ({ items, previousIdsRef, sheetOpen }: UseListChangeAnimationsParams) => {
  const isLargeChange = useMemo(
    () => previousIdsRef.current !== null && countChangedRecipes(previousIdsRef.current, items) > LARGE_CHANGE_THRESHOLD,
    [items, previousIdsRef],
  )

  return !sheetOpen && !isLargeChange
}
