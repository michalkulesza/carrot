import { createContext, useContext } from 'react'

export interface SwipeRowMethods {
  close: () => void
}

export interface SwipeRowCoordinator {
  register: (id: string, methods: SwipeRowMethods) => () => void
  // A drag started on a closed row: close every other row.
  notifyOpening: (id: string) => void
  // The row settled open: close every other row again and (re)start the auto-close timer.
  notifyOpened: (id: string) => void
  // The row is closing, or an open row is being dragged again: stop its auto-close timer.
  notifyClosing: (id: string) => void
  closeAll: () => void
}

const NOOP_COORDINATOR: SwipeRowCoordinator = {
  register: () => () => {},
  notifyOpening: () => {},
  notifyOpened: () => {},
  notifyClosing: () => {},
  closeAll: () => {},
}

export const SwipeRowCoordinatorContext = createContext<SwipeRowCoordinator>(NOOP_COORDINATOR)

export const useSwipeRowCoordinator = () => useContext(SwipeRowCoordinatorContext)
