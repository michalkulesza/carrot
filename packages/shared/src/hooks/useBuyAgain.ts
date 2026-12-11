import { useCallback, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import type { BuyAgainSuggestion, ShoppingListItem } from '../types'
import { shoppingItemNameKey } from '../utils/shoppingItemName'

export const BUY_AGAIN_VISIBLE = 12
export const BUY_AGAIN_FETCH = 24

// Hides suggestions added this session or already unticked on the list; the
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

interface UseBuyAgainOptions {
  items: ShoppingListItem[] | undefined
  onAdd: (suggestion: BuyAgainSuggestion) => Promise<unknown>
  enabled?: boolean
}

export const useBuyAgain = ({ items, onAdd, enabled = true }: UseBuyAgainOptions) => {
  const api = useApiClient()
  // Shares the ['shopping-list'] prefix, so list invalidation also refetches this.
  const query = useQuery({
    queryKey: ['shopping-list', 'buy-again'],
    queryFn: () => api.getBuyAgain(BUY_AGAIN_FETCH),
    enabled,
    staleTime: 30_000,
    // Optional extra: a failing endpoint just hides the card, no retry storm.
    retry: false,
    refetchOnWindowFocus: true,
  })

  // Keys added this session. The ref guards rapid taps synchronously; the state
  // copy drives re-rendering. Keys stay hidden after a successful add (the item
  // is then on the list, which also hides it) and are released only on failure.
  const addedRef = useRef(new Set<string>())
  const [addedKeys, setAddedKeys] = useState<ReadonlySet<string>>(new Set())

  const add = useCallback(
    (suggestion: BuyAgainSuggestion) => {
      const key = shoppingItemNameKey(suggestion.name)
      if (addedRef.current.has(key)) return
      addedRef.current.add(key)
      setAddedKeys(new Set(addedRef.current))
      onAdd(suggestion).catch(() => {
        addedRef.current.delete(key)
        setAddedKeys(new Set(addedRef.current))
      })
    },
    [onAdd]
  )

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
