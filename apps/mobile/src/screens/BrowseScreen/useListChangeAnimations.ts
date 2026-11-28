import { useMemo, type RefObject } from 'react'
import { countChangedRecipes, type BrowseListItem } from './helpers'

const LARGE_CHANGE_THRESHOLD = 8

interface UseListChangeAnimationsParams {
  items: BrowseListItem[]
  previousIdsRef: RefObject<Set<string> | null>
  sheetOpen: boolean
  pendingChangeSize: number
}

// Exits read the props of the last commit, so they are switched off from the urgent render that precedes a deferred list update.
export const useListChangeAnimations = ({
  items,
  previousIdsRef,
  sheetOpen,
  pendingChangeSize,
}: UseListChangeAnimationsParams) => {
  const isLargeChange = useMemo(
    () => previousIdsRef.current !== null && countChangedRecipes(previousIdsRef.current, items) > LARGE_CHANGE_THRESHOLD,
    [items, previousIdsRef],
  )

  return {
    animateExits: !sheetOpen && pendingChangeSize <= LARGE_CHANGE_THRESHOLD,
    animateEnterAndLayout: !sheetOpen && !isLargeChange,
  }
}
