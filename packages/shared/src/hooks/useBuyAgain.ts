import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import type { BuyAgainSuggestion, ShoppingListItem } from '../types'
import { shoppingItemNameKey } from '../utils/shoppingItemName'

export const BUY_AGAIN_VISIBLE = 12
export const BUY_AGAIN_FETCH = 24
const BUY_AGAIN_KEY = ['shopping-list', 'buy-again'] as const

// Hides suggestions tapped and not yet reflected by the server, or already unticked on the list; the
// reserve (items past the first 12) fills the freed slots.
export const selectBuyAgainVisible = (
  data: BuyAgainSuggestion[] | undefined,
  items: ShoppingListItem[] | undefined,
  addedKeys: ReadonlySet<string>,
  limit = BUY_AGAIN_VISIBLE
): BuyAgainSuggestion[] => {
  if (!data) return []
  const onList = new Set(
    (items ?? []).filter((i) => !i.completed).map((i) => shoppingItemNameKey(i.text))
  )
  return data
    .filter((s) => {
      const key = shoppingItemNameKey(s.name)
      return !addedKeys.has(key) && !onList.has(key)
    })
    .slice(0, limit)
}

// Drops keys whose add succeeded before the latest refetch finished (null = still in flight).
// Returns true when anything was released.
export const releaseSettledKeys = (pending: Map<string, number | null>, dataUpdatedAt: number): boolean => {
  let released = false
  for (const [key, addedAt] of pending) {
    if (addedAt !== null && dataUpdatedAt > addedAt) {
      pending.delete(key)
      released = true
    }
  }
  return released
}

interface UseBuyAgainOptions {
  items: ShoppingListItem[] | undefined
  onAdd: (suggestion: BuyAgainSuggestion) => Promise<unknown>
  enabled?: boolean
}

export const useBuyAgain = ({ items, onAdd, enabled = true }: UseBuyAgainOptions) => {
  const api = useApiClient()
  const qc = useQueryClient()
  // Shares the ['shopping-list'] prefix, so list invalidation also refetches this.
  const query = useQuery({
    queryKey: BUY_AGAIN_KEY,
    queryFn: () => api.getBuyAgain(BUY_AGAIN_FETCH),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

  // Keys tapped and awaiting the server's view. Value null = request in flight; a number = when the
  // add succeeded. A key stays hidden only until a refetch completes after that moment, then the
  // server's answer (plus the on-list rule) wins, so an item ticked off later can come back. The ref
  // guards rapid taps synchronously; the state copy drives re-rendering.
  const addedRef = useRef(new Map<string, number | null>())
  const [addedKeys, setAddedKeys] = useState<ReadonlySet<string>>(new Set())
  const sync = useCallback(() => setAddedKeys(new Set(addedRef.current.keys())), [])

  const add = useCallback(
    (suggestion: BuyAgainSuggestion) => {
      const key = shoppingItemNameKey(suggestion.name)
      if (addedRef.current.has(key)) return
      addedRef.current.set(key, null)
      sync()
      onAdd(suggestion).then(
        () => {
          if (!addedRef.current.has(key)) return
          addedRef.current.set(key, Date.now())
          void qc.invalidateQueries({ queryKey: BUY_AGAIN_KEY })
        },
        () => {
          addedRef.current.delete(key)
          sync()
        }
      )
    },
    [onAdd, qc, sync]
  )

  const dataUpdatedAt = query.dataUpdatedAt
  useEffect(() => {
    const released = releaseSettledKeys(addedRef.current, dataUpdatedAt)
    if (released) sync()
  }, [dataUpdatedAt, sync])

  const visible = useMemo(
    () => selectBuyAgainVisible(query.data, items, addedKeys),
    [query.data, items, addedKeys]
  )

  return {
    visible,
    hasAny: visible.length > 0,
    isLoading: query.isLoading,
    add,
    refetch: () => void query.refetch(),
  }
}
