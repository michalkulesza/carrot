import { useCallback, useMemo, useState } from 'react'
import { pruneSelection, toggleId } from './selectionHelpers'

export interface RecipeSelection {
  selectedIds: ReadonlySet<string>
  isSelecting: boolean
  toggle: (id: string) => void
  /** Enters selection mode with this one id selected. */
  start: (id: string) => void
  selectAll: (ids: readonly string[]) => void
  /** Leaves selection mode and forgets every selection. */
  clear: () => void
}

const EMPTY_IDS: ReadonlySet<string> = new Set()

/**
 * Multi-select state for the Recipes page. Pass the ids currently displayed so selections
 * of recipes that were filtered out, deleted or moved away are dropped.
 */
export const useRecipeSelection = (
  availableIds?: readonly string[]
): RecipeSelection => {
  const [isSelecting, setIsSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(EMPTY_IDS)

  // Drop selections that are no longer displayed whenever the visible ids change.
  const [prevAvailableIds, setPrevAvailableIds] = useState(availableIds)
  if (availableIds !== prevAvailableIds) {
    setPrevAvailableIds(availableIds)
    if (availableIds)
      setSelected((current) => pruneSelection(current, availableIds))
  }

  const toggle = useCallback(
    (id: string) => setSelected((current) => toggleId(current, id)),
    []
  )

  const start = useCallback((id: string) => {
    setIsSelecting(true)
    setSelected(new Set([id]))
  }, [])

  const selectAll = useCallback((ids: readonly string[]) => {
    setIsSelecting(true)
    setSelected(new Set(ids))
  }, [])

  const clear = useCallback(() => {
    setIsSelecting(false)
    setSelected(EMPTY_IDS)
  }, [])

  return useMemo(
    () => ({
      selectedIds: selected,
      isSelecting,
      toggle,
      start,
      selectAll,
      clear,
    }),
    [selected, isSelecting, toggle, start, selectAll, clear]
  )
}
