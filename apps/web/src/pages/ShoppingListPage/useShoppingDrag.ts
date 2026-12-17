import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import {
  destinationShoppingCategory,
  displayedShoppingCategory,
  type ShoppingCategory,
  type ShoppingCategoryOrders,
  type ShoppingListItem,
} from '@carrot/shared/types'
import { useDndAccessibility } from '../../hooks/useDndAccessibility'
import { AISLE_DROP_PREFIX } from './aisleDrop'
import type { Aisle } from './shoppingTypes'
import type { ShoppingBoard } from './useShoppingBoard'

const DRAG_START_DISTANCE_PX = 5
// Touch drags start on a long press so a swipe on a row still scrolls the list.
const TOUCH_DRAG_DELAY_MS = 200
const TOUCH_DRAG_TOLERANCE_PX = 8

const isAisleDrop = (id: UniqueIdentifier) =>
  String(id).startsWith(AISLE_DROP_PREFIX)

/**
 * Drag-to-reorder across aisle cards. While an item is dragged, `dragOrder` holds a live copy of the
 * open items per aisle; moving the item into another aisle's list as the pointer crosses it is what
 * makes that aisle's rows shift to open a gap.
 */
export const useShoppingDrag = (board: ShoppingBoard, shownAisles: Aisle[]) => {
  const { incompleteItems, completedItems, categoryOrder, reorder } = board
  const { t } = useTranslation()
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: DRAG_START_DISTANCE_PX },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: TOUCH_DRAG_DELAY_MS,
        tolerance: TOUCH_DRAG_TOLERANCE_PX,
      },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null)
  const [dragOrder, setDragOrder] = useState<Record<string, string[]> | null>(
    null
  )
  const [dragAisles, setDragAisles] = useState<ShoppingCategory[]>([])
  const activeItem = incompleteItems.find((item) => item.id === activeId)
  const itemsById = new Map(
    [...incompleteItems, ...completedItems].map((item) => [item.id, item])
  )

  // Words for the drag announcements: an item's text, or the name of the aisle it is over.
  const describe = useCallback(
    (id: string) =>
      id.startsWith(AISLE_DROP_PREFIX)
        ? t(`shoppingList.categories.${id.slice(AISLE_DROP_PREFIX.length)}`)
        : [...incompleteItems, ...completedItems].find((item) => item.id === id)
            ?.text,
    [t, incompleteItems, completedItems]
  )
  const accessibility = useDndAccessibility(describe)

  const displayedCategory = (item: ShoppingListItem) =>
    displayedShoppingCategory(item.category, categoryOrder)

  const groupIncompleteByAisle = () => {
    const order: Record<string, string[]> = {}
    for (const item of incompleteItems)
      (order[displayedCategory(item)] ??= []).push(item.id)

    return order
  }

  const findContainer = (
    id: UniqueIdentifier,
    order: Record<string, string[]>
  ): string | undefined => {
    if (isAisleDrop(id)) return String(id).slice(AISLE_DROP_PREFIX.length)

    return Object.keys(order).find((category) =>
      order[category]?.includes(String(id))
    )
  }

  // Prefer the row under the pointer. Over an aisle card (padding, gaps,
  // below its last row) fall back to the closest row in that card, so the
  // drop position follows the pointer.
  const collisionDetection: CollisionDetection = (args) => {
    const hits = pointerWithin(args)
    const rowHit = hits.find((hit) => !isAisleDrop(hit.id))
    if (rowHit) return [rowHit]

    const cardHit = hits.find((hit) => isAisleDrop(hit.id))
    if (cardHit && dragOrder) {
      const rowIds = new Set(
        (
          dragOrder[String(cardHit.id).slice(AISLE_DROP_PREFIX.length)] ?? []
        ).filter((id) => id !== args.active.id)
      )
      const nearest = closestCenter({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) =>
          rowIds.has(String(container.id))
        ),
      })

      const [nearestHit] = nearest

      return nearestHit ? [nearestHit] : [cardHit]
    }

    return closestCenter(args).slice(0, 1)
  }

  const handleDragStart = (event: DragStartEvent) => {
    setDragOrder(groupIncompleteByAisle())
    setDragAisles(shownAisles.map((aisle) => aisle.category))
    setActiveId(event.active.id)
  }

  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !dragOrder) return
    const from = findContainer(active.id, dragOrder)
    const to = findContainer(over.id, dragOrder)
    if (!from || !to || from === to) return

    setDragOrder((current) => {
      if (!current) return current
      const target = current[to] ?? []
      const overIndex = target.indexOf(String(over.id))
      const dragged = active.rect.current.translated
      const below =
        dragged !== null &&
        dragged.top + dragged.height / 2 > over.rect.top + over.rect.height / 2
      const insertAt =
        overIndex === -1 ? target.length : overIndex + (below ? 1 : 0)

      return {
        ...current,
        [from]: (current[from] ?? []).filter((id) => id !== String(active.id)),
        [to]: [
          ...target.slice(0, insertAt),
          String(active.id),
          ...target.slice(insertAt),
        ],
      }
    })
  }

  const clearDrag = () => {
    setActiveId(null)
    setDragOrder(null)
    setDragAisles([])
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const order = dragOrder
    clearDrag()
    if (!order) return

    const container = findContainer(active.id, order)
    const overContainer = over ? findContainer(over.id, order) : undefined
    const finalOrder = { ...order }
    if (
      container &&
      over &&
      overContainer === container &&
      !isAisleDrop(over.id)
    ) {
      const list = order[container] ?? []
      const oldIndex = list.indexOf(String(active.id))
      const newIndex = list.indexOf(String(over.id))
      if (oldIndex !== -1 && newIndex !== -1)
        finalOrder[container] = arrayMove(list, oldIndex, newIndex)
    }

    // Send only the aisles whose order or membership changed, so two quick drags in different
    // aisles don't overwrite each other with a stale copy of the whole board.
    const initialOrder = groupIncompleteByAisle()
    const changedAisles = Object.keys(finalOrder).filter(
      (aisle) =>
        (finalOrder[aisle] ?? []).join() !== (initialOrder[aisle] ?? []).join()
    )
    if (changedAisles.length === 0) return

    const categoryOrders: ShoppingCategoryOrders = {}
    for (const aisle of changedAisles) {
      for (const id of finalOrder[aisle] ?? []) {
        const item = itemsById.get(id)
        if (!item) continue

        const category = destinationShoppingCategory(
          item.category,
          aisle as ShoppingCategory,
          categoryOrder
        )
        ;(categoryOrders[category] ??= []).push(id)
      }
    }
    reorder.mutate(categoryOrders)
  }

  // While dragging, aisles keep the cards they had when the drag started, and the remaining aisles
  // are appended so any of them can receive the item without the existing cards moving.
  const visibleAisles: Aisle[] = dragOrder
    ? [
        ...dragAisles,
        ...categoryOrder.filter((category) => !dragAisles.includes(category)),
      ].map((category) => ({
        category,
        items: [
          ...(dragOrder[category] ?? []).flatMap((id) => {
            const item = itemsById.get(id)

            return item ? [{ ...item, category }] : []
          }),
          ...completedItems.filter(
            (item) => displayedCategory(item) === category
          ),
        ],
      }))
    : shownAisles

  return {
    sensors,
    accessibility,
    collisionDetection,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    clearDrag,
    activeItem,
    isDragging: dragOrder !== null,
    dragOrder,
    displayedCategory,
    visibleAisles,
  }
}

export type ShoppingDrag = ReturnType<typeof useShoppingDrag>
