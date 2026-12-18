import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApiClient } from '../api/context'
import type {
  PresenceUser,
  ShoppingCategory,
  ShoppingCategoryOrders,
  ShoppingListItem,
  ShoppingListItemInput,
} from '../types'
import { compareShoppingItems, toggleShoppingItem } from '../utils/shoppingListOrder'

/** Longest item text the inputs accept (the server also takes longer ingredient lines from recipes). */
export const SHOPPING_ITEM_MAX_LENGTH = 200

const QUERY_KEY = ['shopping-list'] as const
const EMPTY_ITEMS: ShoppingListItem[] = []
const BUY_AGAIN_KEY = [...QUERY_KEY, 'buy-again'] as const
const KEEPALIVE_INTERVAL_MS = 8_000
const BUY_AGAIN_REFRESH_DEBOUNCE_MS = 1_000

const listSignature = (items: ShoppingListItem[] | undefined) =>
  (items ?? []).map((i) => `${i.id}|${i.text}|${i.completed ? 1 : 0}`).sort().join('\n')

interface UseShoppingListOptions {
  /** Called when a mutation fails (its optimistic change has already been rolled back). */
  onError?: (error: unknown) => void
}

type ItemsUpdater = (items: ShoppingListItem[]) => ShoppingListItem[]

export const useShoppingList = ({ onError }: UseShoppingListOptions = {}) => {
  const api = useApiClient()
  const qc = useQueryClient()
  const [presence, setPresence] = useState<PresenceUser[]>([])
  const editingItemIdRef = useRef<string | null>(null)
  const keepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve())
  const pendingWriteCountRef = useRef(0)
  const latestActionIdRef = useRef(0)
  const latestToggleByIdRef = useRef(new Map<string, number>())
  const onErrorRef = useRef(onError)
  useEffect(() => {
    onErrorRef.current = onError
  })

  const reportError = useCallback((error: unknown) => onErrorRef.current?.(error), [])

  const patchItems = useCallback(
    (update: ItemsUpdater) =>
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, (current = []) => update(current)),
    [qc]
  )

  // Rollback for removals: put back only the items that are not in the list (per item, so unrelated
  // optimistic changes made meanwhile survive).
  const reinsertItems = useCallback(
    (removed: ShoppingListItem[]) => {
      if (removed.length === 0) return
      patchItems((current) => {
        const present = new Set(current.map((item) => item.id))
        const missing = removed.filter((item) => !present.has(item.id))
        return missing.length > 0 ? [...current, ...missing] : current
      })
    },
    [patchItems]
  )

  // Live snapshots are ignored while a write is in flight (they would overwrite the optimistic
  // state), so every mutation brackets itself with these: begin in onMutate, end in onSettled
  // (which runs on every path), and the list is refetched once the last write settles.
  const beginWrite = useCallback(() => {
    pendingWriteCountRef.current += 1
  }, [])

  const endWrite = useCallback(() => {
    pendingWriteCountRef.current = Math.max(0, pendingWriteCountRef.current - 1)
    if (pendingWriteCountRef.current === 0) {
      void qc.invalidateQueries({ queryKey: QUERY_KEY, exact: true })
    }
  }, [qc])

  // Every server write goes through one queue so they reach the server in the order the user made them
  // (an add is never overtaken by the delete of the same item).
  const enqueueWrite = useCallback(<T,>(write: () => Promise<T>) => {
    const queuedWrite = writeQueueRef.current.then(write, write)
    writeQueueRef.current = queuedWrite.then(
      () => undefined,
      () => undefined
    )

    return queuedWrite
  }, [])

  useEffect(() => {
    let refreshTimer: ReturnType<typeof setTimeout> | null = null
    const cancel = api.subscribeShoppingList(
      (items) => {
        if (pendingWriteCountRef.current === 0) {
          const changed =
            listSignature(qc.getQueryData<ShoppingListItem[]>(QUERY_KEY)) !== listSignature(items)
          qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, items)
          // Live snapshots (other household members) bypass invalidation, so refresh Buy again
          // once the list settles. Debounced to avoid refetch storms.
          if (changed) {
            if (refreshTimer) clearTimeout(refreshTimer)
            refreshTimer = setTimeout(() => {
              refreshTimer = null
              void qc.invalidateQueries({ queryKey: BUY_AGAIN_KEY })
            }, BUY_AGAIN_REFRESH_DEBOUNCE_MS)
          }
        }
      },
      (users) => setPresence(users)
    )
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer)
      cancel()
    }
  }, [api, qc])

  const setEditing = useCallback(
    (itemId: string | null) => {
      const wasEditing = editingItemIdRef.current !== null
      editingItemIdRef.current = itemId
      if (keepaliveRef.current) {
        clearInterval(keepaliveRef.current)
        keepaliveRef.current = null
      }
      if (itemId) {
        api.postPresence('start', itemId).catch(() => {})
        keepaliveRef.current = setInterval(() => {
          api.postPresence('keepalive', editingItemIdRef.current).catch(() => {})
        }, KEEPALIVE_INTERVAL_MS)
      } else if (wasEditing) {
        api.postPresence('stop', null).catch(() => {})
      }
    },
    [api]
  )

  useEffect(() => {
    return () => {
      if (keepaliveRef.current) clearInterval(keepaliveRef.current)
      if (editingItemIdRef.current) api.postPresence('stop', null).catch(() => {})
    }
  }, [api])

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: api.listShoppingList,
  })

  const addItems = useMutation({
    mutationFn: (items: ShoppingListItemInput[]) =>
      enqueueWrite(async () => {
        const addedItems = await api.addShoppingListItems(items)
        // The server may assign a different id when the client's was already taken; swap those in.
        const requestedIds = new Set(items.map((item) => item.id))
        const addedIds = new Set(addedItems.map((item) => item.id))
        patchItems((current) => {
          const replaced = current
            .filter((item) => !requestedIds.has(item.id) || addedIds.has(item.id))
            .map((item) => addedItems.find((added) => added.id === item.id) ?? item)
          const present = new Set(replaced.map((item) => item.id))
          return [...replaced, ...addedItems.filter((added) => !present.has(added.id))]
        })

        return addedItems
      }),
    onMutate: async (items) => {
      beginWrite()
      const actionId = ++latestActionIdRef.current
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      const nextPositionByCategory: Partial<Record<ShoppingCategory, number>> = {}

      for (const item of previousItems) {
        if (!item.completed) {
          nextPositionByCategory[item.category] = Math.max(
            nextPositionByCategory[item.category] ?? -1,
            item.position + 1
          )
        }
      }

      const now = new Date().toISOString()
      const optimisticItems = items.map((input) => {
        const position = nextPositionByCategory[input.category] ?? 0
        nextPositionByCategory[input.category] = position + 1

        return {
          id: input.id,
          user_id: '',
          household_id: null,
          text: input.text,
          category: input.category,
          completed: false,
          position,
          restore_before_id: null,
          created_at: now,
          updated_at: now,
        }
      })
      patchItems((current) => [...current, ...optimisticItems])
      return { actionId, itemIds: optimisticItems.map((item) => item.id) }
    },
    onError: (error, _items, context) => {
      if (context) {
        patchItems((current) => current.filter((item) => !context.itemIds.includes(item.id)))
      }
      reportError(error)
    },
    onSettled: endWrite,
  })

  const toggle = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      enqueueWrite(async () => {
        return api.updateShoppingListItem(id, { completed: !completed })
      }),
    onMutate: async ({ id, completed }) => {
      beginWrite()
      const actionId = ++latestActionIdRef.current
      latestToggleByIdRef.current.set(id, actionId)
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      const previousItem = previousItems.find((item) => item.id === id)

      // Written before any await so the tap's own render already shows the flip. Cancelling an in-flight
      // fetch reverts to the latest manual write, so this survives; a fetch that resolved first is re-applied.
      if (previousItem) {
        qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, toggleShoppingItem(previousItems, id, !completed))
      }
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      if (!previousItem) return { actionId, previousItem: null }

      if (latestToggleByIdRef.current.get(id) === actionId) {
        const currentItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
        const nextItems = toggleShoppingItem(currentItems, id, !completed)
        if (nextItems !== currentItems) qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, nextItems)
      }
      return { actionId, previousItem }
    },
    onError: (error, { id }, context) => {
      // Roll back this item only, and only if no later tap on it has superseded this one.
      if (context?.previousItem && latestToggleByIdRef.current.get(id) === context.actionId) {
        const { previousItem } = context
        patchItems((current) =>
          current.map((item) => (item.id === previousItem.id ? previousItem : item))
        )
      }
      reportError(error)
    },
    onSettled: endWrite,
  })

  const restoreItems = useCallback(
    (previous: ShoppingListItem[], actionId: number) => {
      const byId = new Map(
        previous
          .filter((item) => latestToggleByIdRef.current.get(item.id) === actionId)
          .map((item) => [item.id, item])
      )
      if (byId.size === 0) return
      patchItems((current) => current.map((item) => byId.get(item.id) ?? item))
    },
    [patchItems]
  )

  // Bulk tick/untick to an absolute state (one request, one optimistic update).
  const toggleMany = useMutation({
    mutationFn: ({ ids, completed }: { ids: string[]; completed: boolean }) =>
      enqueueWrite(() => api.setShoppingListItemsCompleted(ids, completed)),
    onMutate: async ({ ids, completed }) => {
      beginWrite()
      const actionId = ++latestActionIdRef.current
      for (const id of ids) latestToggleByIdRef.current.set(id, actionId)
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      const wanted = new Set(ids)
      const previousById = new Map(
        previousItems.filter((item) => wanted.has(item.id)).map((item) => [item.id, item])
      )
      patchItems((current) =>
        [...previousById.keys()].reduce(
          (next, id) => toggleShoppingItem(next, id, completed),
          current
        )
      )
      return { actionId, previousById }
    },
    onSuccess: (updatedIds, _variables, context) => {
      const updated = new Set(updatedIds)
      const skipped = [...context.previousById.values()].filter((item) => !updated.has(item.id))
      if (skipped.length > 0) restoreItems(skipped, context.actionId)
    },
    onError: (error, _variables, context) => {
      if (context) restoreItems([...context.previousById.values()], context.actionId)
      reportError(error)
    },
    onSettled: endWrite,
  })

  const reorder = useMutation({
    mutationFn: (categoryOrders: ShoppingCategoryOrders) =>
      enqueueWrite(async () => {
        return api.reorderShoppingList(categoryOrders)
      }),
    onMutate: async (categoryOrders) => {
      beginWrite()
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      const orderById = new Map<string, { category: ShoppingCategory; position: number }>()

      for (const [category, itemIds] of Object.entries(categoryOrders) as [
        ShoppingCategory,
        string[],
      ][]) {
        itemIds.forEach((id, position) => orderById.set(id, { category, position }))
      }

      const previousById = new Map<string, ShoppingListItem>()
      const optimisticById = new Map<string, ShoppingListItem>()
      patchItems((current) =>
        current.map((item) => {
          const order = orderById.get(item.id)
          if (!order || item.completed) return item

          const next = { ...item, category: order.category, position: order.position }
          previousById.set(item.id, item)
          optimisticById.set(item.id, next)
          return next
        })
      )
      return { previousItems, previousById, optimisticById }
    },
    onError: (error, _categoryOrders, context) => {
      if (context) {
        // Per item, and only items still showing this reorder's optimistic placement.
        patchItems((current) =>
          current.map((item) => {
            const optimistic = context.optimisticById.get(item.id)
            const previous = context.previousById.get(item.id)
            return optimistic &&
              previous &&
              item.category === optimistic.category &&
              item.position === optimistic.position
              ? previous
              : item
          })
        )
      }
      reportError(error)
    },
    onSettled: endWrite,
  })

  const editText = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      enqueueWrite(() => api.updateShoppingListItem(id, { text })),
    onMutate: async ({ id, text }) => {
      beginWrite()
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousText = (qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []).find(
        (item) => item.id === id
      )?.text
      patchItems((current) => current.map((item) => (item.id === id ? { ...item, text } : item)))
      return { previousText }
    },
    onError: (error, { id, text }, context) => {
      const previousText = context?.previousText
      if (previousText !== undefined) {
        patchItems((current) =>
          current.map((item) =>
            item.id === id && item.text === text ? { ...item, text: previousText } : item
          )
        )
      }
      reportError(error)
    },
    onSettled: endWrite,
  })

  const remove = useMutation({
    mutationFn: (id: string) => enqueueWrite(() => api.deleteShoppingListItem(id)),
    onMutate: async (id) => {
      beginWrite()
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItem = (qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []).find(
        (item) => item.id === id
      )
      patchItems((current) => current.filter((item) => item.id !== id))
      return { previousItem }
    },
    onError: (error, _id, context) => {
      if (context?.previousItem) reinsertItems([context.previousItem])
      reportError(error)
    },
    onSettled: endWrite,
  })

  // Bulk delete (one request, one optimistic update). Resolves with the ids the server really
  // deleted; the rest (for example items another member is editing) reappear.
  const removeMany = useMutation({
    mutationFn: (ids: string[]) => enqueueWrite(() => api.deleteShoppingListItems(ids)),
    onMutate: async (ids) => {
      beginWrite()
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const wanted = new Set(ids)
      const previousItems = (qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []).filter((item) =>
        wanted.has(item.id)
      )
      patchItems((current) => current.filter((item) => !wanted.has(item.id)))
      return { previousItems }
    },
    onSuccess: (deletedIds, _ids, context) => {
      const deleted = new Set(deletedIds)
      reinsertItems(context.previousItems.filter((item) => !deleted.has(item.id)))
    },
    onError: (error, _ids, context) => {
      if (context) reinsertItems(context.previousItems)
      reportError(error)
    },
    onSettled: endWrite,
  })

  const clearCompleted = useMutation({
    mutationFn: () => enqueueWrite(() => api.clearCompletedShoppingList()),
    onMutate: async () => {
      beginWrite()
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = (qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []).filter(
        (item) => item.completed
      )
      patchItems((current) => current.filter((item) => !item.completed))
      return { previousItems }
    },
    onError: (error, _variables, context) => {
      if (context) reinsertItems(context.previousItems)
      reportError(error)
    },
    onSettled: endWrite,
  })

  const items = query.data ?? EMPTY_ITEMS
  const incompleteItems = useMemo(
    () => items.filter((item) => !item.completed).sort(compareShoppingItems),
    [items]
  )
  const completedItems = useMemo(
    () => items.filter((item) => item.completed).sort(compareShoppingItems),
    [items]
  )

  return {
    items,
    incompleteItems,
    completedItems,
    isLoading: query.isLoading,
    error: query.error,
    presence,
    setEditing,
    addItems,
    toggle,
    toggleMany,
    editText,
    reorder,
    remove,
    removeMany,
    clearCompleted,
  }
}
