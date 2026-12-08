import { useMemo, useRef } from 'react'
import type { SwipeRowCoordinator, SwipeRowMethods } from './SwipeRowCoordinator'

// Screen-level registry: lets at most one row keep its delete action revealed across every aisle card.
export const useCreateSwipeRowCoordinator = (): SwipeRowCoordinator => {
  const rowsRef = useRef(new Map<string, SwipeRowMethods>())

  return useMemo<SwipeRowCoordinator>(() => ({
    register: (id, methods) => {
      rowsRef.current.set(id, methods)
      return () => {
        if (rowsRef.current.get(id) === methods) rowsRef.current.delete(id)
      }
    },
    notifyOpening: (id) => {
      rowsRef.current.forEach((methods, rowId) => {
        if (rowId !== id) methods.close()
      })
    },
    closeAll: () => rowsRef.current.forEach((methods) => methods.close()),
  }), [])
}
