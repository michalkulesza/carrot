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

const QUERY_KEY = ['shopping-list'] as const
const EMPTY_ITEMS: ShoppingListItem[] = []
const BUY_AGAIN_KEY = [...QUERY_KEY, 'buy-again'] as const
const KEEPALIVE_INTERVAL_MS = 8_000
const BUY_AGAIN_REFRESH_DEBOUNCE_MS = 1_000

const listSignature = (items: ShoppingListItem[] | undefined) =>
  (items ?? []).map((i) => `${i.id}|${i.text}|${i.completed ? 1 : 0}`).sort().join('\n')

export const useShoppingList = () => {
  const api = useApiClient()
  const qc = useQueryClient()
  const [presence, setPresence] = useState<PresenceUser[]>([])
  const editingItemIdRef = useRef<string | null>(null)
  const keepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve())
  const pendingWriteCountRef = useRef(0)
  const latestActionIdRef = useRef(0)
  const latestToggleByIdRef = useRef(new Map<string, number>())

  const enqueueWrite = useCallback(
    <T,>(write: () => Promise<T>) => {
      const queuedWrite = writeQueueRef.current.then(write, write)
      writeQueueRef.current = queuedWrite.then(
        () => undefined,
        () => undefined
      )

      return queuedWrite.finally(() => {
        pendingWriteCountRef.current -= 1
        if (pendingWriteCountRef.current === 0) {
          void qc.invalidateQueries({ queryKey: QUERY_KEY, exact: true })
        }
      })
    },
    [qc]
  )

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
      } else {
        api.postPresence('stop', null).catch(() => {})
      }
    },
    [api]
  )

  useEffect(() => {
    return () => {
      if (keepaliveRef.current) clearInterval(keepaliveRef.current)
      api.postPresence('stop', null).catch(() => {})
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
        qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, (current = []) =>
          current.map((item) => addedItems.find((added) => added.id === item.id) ?? item)
        )

        return addedItems
      }),
    onMutate: async (items) => {
      pendingWriteCountRef.current += 1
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
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, [...previousItems, ...optimisticItems])
      return { actionId, itemIds: optimisticItems.map((item) => item.id) }
    },
    onError: (_error, _items, context) => {
      if (!context) return
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, (current = []) =>
        current.filter((item) => !context.itemIds.includes(item.id))
      )
    },
  })

  const toggle = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      enqueueWrite(async () => {
        return api.updateShoppingListItem(id, { completed: !completed })
      }),
    onMutate: async ({ id, completed }) => {
      pendingWriteCountRef.current += 1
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
    onError: (_error, _variables, context) => {
      if (!context?.previousItem || context.actionId !== latestActionIdRef.current) return
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, (current = []) =>
        current.map((item) =>
          item.id === context.previousItem.id ? context.previousItem : item
        )
      )
    },
  })

  const reorder = useMutation({
    mutationFn: (categoryOrders: ShoppingCategoryOrders) =>
      enqueueWrite(async () => {
        return api.reorderShoppingList(categoryOrders)
      }),
    onMutate: async (categoryOrders) => {
      pendingWriteCountRef.current += 1
      const actionId = ++latestActionIdRef.current
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      const orderById = new Map<string, { category: ShoppingCategory; position: number }>()

      for (const [category, itemIds] of Object.entries(categoryOrders) as [
        ShoppingCategory,
        string[],
      ][]) {
        itemIds.forEach((id, position) => orderById.set(id, { category, position }))
      }

      qc.setQueryData<ShoppingListItem[]>(
        QUERY_KEY,
        previousItems.map((item) => {
          const order = orderById.get(item.id)
          return order && !item.completed
            ? { ...item, category: order.category, position: order.position }
            : item
        })
      )
      return { actionId, previousItems }
    },
    onError: (_error, _categoryOrders, context) => {
      if (!context || context.actionId !== latestActionIdRef.current) return
      qc.setQueryData(QUERY_KEY, context.previousItems)
    },
  })

  const editText = useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      api.updateShoppingListItem(id, { text }),
    onMutate: async ({ id, text }) => {
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      qc.setQueryData<ShoppingListItem[]>(
        QUERY_KEY,
        previousItems.map((item) => (item.id === id ? { ...item, text } : item))
      )
      return { previousItems }
    },
    onError: (_error, _variables, context) => {
      if (context) qc.setQueryData(QUERY_KEY, context.previousItems)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: QUERY_KEY, exact: true }),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteShoppingListItem(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, previousItems.filter((item) => item.id !== id))
      return { previousItems }
    },
    onError: (_error, _id, context) => {
      if (context) qc.setQueryData(QUERY_KEY, context.previousItems)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: QUERY_KEY, exact: true }),
  })

  const clearCompleted = useMutation({
    mutationFn: () => api.clearCompletedShoppingList(),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: QUERY_KEY })
      const previousItems = qc.getQueryData<ShoppingListItem[]>(QUERY_KEY) ?? []
      qc.setQueryData<ShoppingListItem[]>(QUERY_KEY, previousItems.filter((item) => !item.completed))
      return { previousItems }
    },
    onError: (_error, _variables, context) => {
      if (context) qc.setQueryData(QUERY_KEY, context.previousItems)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: QUERY_KEY, exact: true }),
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
    editText,
    reorder,
    remove,
    clearCompleted,
  }
}
